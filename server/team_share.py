#!/usr/bin/env python3
"""Isolated team service. Run `python team_share.py --help` for administration.

The database is deliberately separate from the workstation and the OSS/AI service.
Put this behind an HTTPS reverse proxy on a real server; do not expose port directly.
"""
import argparse
import datetime as dt
import hashlib
import hmac
import json
import os
import secrets
import sqlite3
import sys
import time
from http import cookies
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse, parse_qs, unquote

SCHEMA = '''
PRAGMA foreign_keys=ON;
CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY, username TEXT UNIQUE NOT NULL, name TEXT NOT NULL, salt TEXT NOT NULL, password TEXT NOT NULL, admin INTEGER NOT NULL DEFAULT 0, active INTEGER NOT NULL DEFAULT 1);
CREATE TABLE IF NOT EXISTS sessions(token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), expires INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS projects(id TEXT PRIMARY KEY, name TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS memberships(project_id TEXT NOT NULL REFERENCES projects(id), user_id TEXT NOT NULL REFERENCES users(id), role TEXT NOT NULL CHECK(role IN ('lead','member')), PRIMARY KEY(project_id,user_id));
CREATE TABLE IF NOT EXISTS tasks(id TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES projects(id), owner_id TEXT REFERENCES users(id), data TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS submissions(project_id TEXT NOT NULL REFERENCES projects(id), user_id TEXT NOT NULL REFERENCES users(id), week TEXT NOT NULL, content TEXT NOT NULL, updated_at INTEGER NOT NULL, PRIMARY KEY(project_id,user_id,week));
CREATE INDEX IF NOT EXISTS task_project ON tasks(project_id);
'''

class ClosingConnection(sqlite3.Connection):
    def __exit__(self, exc_type, exc_value, traceback):
        try:
            return super().__exit__(exc_type, exc_value, traceback)
        finally:
            self.close()

def connect(path):
    db = sqlite3.connect(path, timeout=15, factory=ClosingConnection)
    db.row_factory = sqlite3.Row
    db.execute('PRAGMA foreign_keys=ON')
    db.execute('PRAGMA busy_timeout=15000')
    return db

def init(path):
    Path(path).resolve().parent.mkdir(parents=True, exist_ok=True)
    with connect(path) as db:
        db.executescript(SCHEMA)

def password_hash(password, salt):
    return hashlib.scrypt(password.encode(), salt=bytes.fromhex(salt), n=16384, r=8, p=1).hex()

def id_for(prefix):
    return prefix + '_' + secrets.token_hex(12)

def week_ok(value):
    try:
        date = dt.date.fromisoformat(value)
        return date.isoformat() == value and date.weekday() == 0
    except (ValueError, TypeError):
        return False

class APIError(Exception):
    def __init__(self, status, message): self.status, self.message = status, message

def require(condition, status, message):
    if not condition: raise APIError(status, message)

def task_data(row):
    data = json.loads(row['data'])
    data['id'], data['projectId'], data['ownerId'] = row['id'], row['project_id'], row['owner_id'] or ''
    return data

class TeamServer(ThreadingHTTPServer):
    daemon_threads = True
    def __init__(self, address, db_path, static, secure):
        super().__init__(address, Handler)
        self.db_path, self.static, self.secure = db_path, Path(static).resolve(), secure
        self.attempts = {}

class Handler(BaseHTTPRequestHandler):
    server_version = 'TeamShare/1'
    def log_message(self, fmt, *args):
        # Do not log request bodies or credentials.
        sys.stderr.write('%s %s\n' % (self.log_date_time_string(), fmt % args))

    def send_json(self, status, data, extra=None):
        raw = json.dumps(data, ensure_ascii=False).encode()
        self.send_response(status)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Content-Length', str(len(raw)))
        self.send_header('Cache-Control', 'no-store')
        self.send_header('X-Content-Type-Options', 'nosniff')
        for k, v in (extra or {}).items(): self.send_header(k, v)
        self.end_headers()
        self.wfile.write(raw)

    def read_json(self):
        try:
            length = int(self.headers.get('Content-Length', '0'))
            require(0 < length <= 2_000_000, 413, '请求大小不合适')
            require(self.headers.get_content_type() == 'application/json', 415, '需要 JSON')
            obj = json.loads(self.rfile.read(length))
            require(isinstance(obj, dict), 400, '需要 JSON 对象')
            return obj
        except (ValueError, UnicodeDecodeError): raise APIError(400, 'JSON 格式错误')

    def cookie(self, token='', max_age=0):
        return 'team_session=%s; Path=/; HttpOnly; SameSite=Strict; Max-Age=%d%s' % (token, max_age, '; Secure' if self.server.secure else '')

    def user(self, db):
        jar = cookies.SimpleCookie()
        try: jar.load(self.headers.get('Cookie', ''))
        except cookies.CookieError: pass
        token = jar.get('team_session')
        digest = hashlib.sha256(token.value.encode()).hexdigest() if token else ''
        row = db.execute('SELECT u.id,u.username,u.name,u.admin FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires>? AND u.active=1', (digest, int(time.time()))).fetchone()
        require(row, 401, '请先登录')
        return row

    def check_origin(self):
        origin = self.headers.get('Origin')
        require(origin is not None, 403, '缺少来源')
        parsed = urlparse(origin)
        require(parsed.netloc == self.headers.get('Host') and parsed.scheme == ('https' if self.server.secure else 'http'), 403, '来源不匹配')

    def membership(self, db, uid, pid, lead=False):
        row = db.execute('SELECT role FROM memberships WHERE project_id=? AND user_id=?', (pid, uid)).fetchone()
        require(row and (not lead or row['role'] == 'lead'), 403, '无项目权限')
        return row['role']

    def do_GET(self): self.handle_request()
    def do_POST(self): self.handle_request()
    def do_PATCH(self): self.handle_request()

    def handle_request(self):
        parsed = urlparse(self.path)
        if not parsed.path.startswith('/api/'):
            if self.command == 'GET': return self.static_file(parsed.path)
            return self.send_json(404, {'error':'不存在'})
        try:
            if self.command in ('POST', 'PATCH'): self.check_origin()
            with connect(self.server.db_path) as db:
                # Acquire the write lock before reading, preventing concurrent updates
                # from replacing a newer task or its progress log.
                if self.command in ('POST', 'PATCH'): db.execute('BEGIN IMMEDIATE')
                data, extra = self.route(db, parsed)
            self.send_json(200, data, extra)
        except APIError as e: self.send_json(e.status, {'error':e.message})
        except (sqlite3.Error, KeyError, TypeError, ValueError) as e:
            self.log_message('request error: %s', type(e).__name__)
            self.send_json(400, {'error':'请求无效或数据冲突'})

    def route(self, db, parsed):
        path, method = parsed.path, self.command
        if path == '/api/team/login' and method == 'POST':
            body = self.read_json()
            username, password = body.get('username', ''), body.get('password', '')
            require(isinstance(username, str) and isinstance(password, str) and len(password) <= 256, 400, '账号或密码无效')
            key = self.client_address[0]
            now = time.time()
            attempts = [x for x in self.server.attempts.get(key, []) if x > now - 300]
            require(len(attempts) < 20, 429, '尝试次数过多，请稍后重试')
            row = db.execute('SELECT * FROM users WHERE username=? AND active=1', (username,)).fetchone()
            valid = row and hmac.compare_digest(password_hash(password, row['salt']), row['password'])
            if not valid:
                attempts.append(now); self.server.attempts[key] = attempts
                raise APIError(401, '账号或密码错误')
            self.server.attempts.pop(key, None)
            token = secrets.token_urlsafe(32)
            db.execute('DELETE FROM sessions WHERE expires<=?', (int(now),))
            db.execute('INSERT INTO sessions VALUES(?,?,?)', (hashlib.sha256(token.encode()).hexdigest(), row['id'], int(now)+43200))
            return {'user':{'id':row['id'],'username':row['username'],'name':row['name'],'admin':bool(row['admin'])}}, {'Set-Cookie':self.cookie(token, 43200)}
        user = self.user(db)
        if path == '/api/team/me' and method == 'GET':
            return {'user':{'id':user['id'],'username':user['username'],'name':user['name'],'admin':bool(user['admin'])}}, None
        if path == '/api/team/logout' and method == 'POST':
            jar = cookies.SimpleCookie(); jar.load(self.headers.get('Cookie',''))
            token = jar.get('team_session')
            if token: db.execute('DELETE FROM sessions WHERE token_hash=?', (hashlib.sha256(token.value.encode()).hexdigest(),))
            return {'ok':True}, {'Set-Cookie':self.cookie()}
        if path == '/api/team/projects' and method == 'GET':
            rows = db.execute('SELECT p.id,p.name,m.role FROM projects p JOIN memberships m ON m.project_id=p.id WHERE m.user_id=? ORDER BY p.name', (user['id'],)).fetchall()
            return {'projects':[dict(r) for r in rows]}, None
        if path == '/api/team/import' and method == 'POST':
            require(user['admin'], 403, '仅管理员可导入')
            b = self.read_json(); project = b.get('project'); members = b.get('members', []); tasks = b.get('tasks', [])
            require(isinstance(project, dict) and isinstance(members,list) and isinstance(tasks,list), 400, '导入格式错误')
            pid, name = project.get('id'), project.get('name')
            require(isinstance(pid,str) and 0 < len(pid) <= 200 and '/' not in pid and isinstance(name,str) and 0 < len(name.strip()) <= 200, 400, '项目无效')
            require(not db.execute('SELECT 1 FROM projects WHERE id=?',(pid,)).fetchone(), 409, '项目已存在，未覆盖')
            mapped = {}; usernames = set()
            for m in members:
                require(isinstance(m,dict) and isinstance(m.get('id'),str) and isinstance(m.get('username'),str), 400, '成员映射无效')
                account = db.execute('SELECT id FROM users WHERE username=? AND active=1',(m['username'],)).fetchone()
                require(account and m['id'] not in mapped and account['id'] not in usernames, 400, '成员账号不存在或映射重复')
                mapped[m['id']] = account['id']; usernames.add(account['id'])
            for task in tasks:
                require(isinstance(task,dict) and isinstance(task.get('id'),str) and task.get('projectId')==pid and (not task.get('ownerId') or task['ownerId'] in mapped), 400, '任务项目或负责人映射无效')
                require(task.get('id') and len(task['id']) <= 200 and task.get('status') in ('todo','doing','review','done') and isinstance(task.get('title'),str) and 0 < len(task['title'].strip()) <= 300 and task.get('priority') in ('high','mid','low'),400,'任务格式无效')
                require(isinstance(task.get('logs'),list) and len(task['logs'])<=1000 and all(isinstance(log,dict) and isinstance(log.get('text'),str) and len(log['text'])<=5000 and isinstance(log.get('at'),str) and isinstance(log.get('id'),str) for log in task['logs']),400,'任务进展格式无效')
            db.execute('INSERT INTO projects VALUES(?,?)',(pid,name.strip()))
            db.execute('INSERT INTO memberships VALUES(?,?,?)',(pid,user['id'],'lead'))
            for uid in mapped.values():
                if uid != user['id']: db.execute('INSERT INTO memberships VALUES(?,?,?)',(pid,uid,'member'))
            for task in tasks:
                db.execute('INSERT INTO tasks VALUES(?,?,?,?)',(task['id'],pid,mapped.get(task.get('ownerId')),json.dumps(task,ensure_ascii=False)))
            return {'ok':True,'projectId':pid,'members':len(mapped),'tasks':len(tasks)},None
        parts = [unquote(x) for x in path.split('/') if x]
        if len(parts)==5 and parts[:3]==['api','team','projects']:
            pid, action = parts[3], parts[4]
            role = self.membership(db,user['id'],pid)
            if action == 'tasks' and method == 'GET':
                members = db.execute('SELECT u.id,u.name,m.role FROM memberships m JOIN users u ON u.id=m.user_id WHERE m.project_id=? AND u.active=1 ORDER BY u.name',(pid,)).fetchall()
                rows = db.execute('SELECT * FROM tasks WHERE project_id=?'+('' if role=='lead' else ' AND owner_id=?'),(pid,) if role=='lead' else (pid,user['id'])).fetchall()
                return {'tasks':[task_data(r) for r in rows], 'members':[dict(r) for r in members]},None
            if action == 'tasks' and method == 'POST':
                require(role=='lead',403,'仅负责人可分配任务')
                b=self.read_json(); title=b.get('title'); owner=b.get('ownerId','')
                require(isinstance(title,str) and 0<len(title.strip())<=300,400,'任务标题无效')
                if owner: self.membership(db,owner,pid)
                require(b.get('priority','mid') in ('high','mid','low'),400,'优先级无效')
                now=int(time.time()*1000); tid=id_for('task')
                data={'id':tid,'projectId':pid,'title':title.strip(),'desc':str(b.get('desc',''))[:5000],'acceptance':str(b.get('acceptance',''))[:5000],'priority':b.get('priority','mid'),'ownerId':owner,'status':'todo','startAt':'','dueAt':str(b.get('dueAt',''))[:10],'logs':[],'createdAt':now,'updatedAt':now,'code':''}
                db.execute('INSERT INTO tasks VALUES(?,?,?,?)',(tid,pid,owner or None,json.dumps(data,ensure_ascii=False)))
                return {'task':data},None
            if action == 'submission' and method == 'POST':
                b=self.read_json(); week=b.get('week'); content=b.get('content')
                require(week_ok(week) and isinstance(content,str) and 0<len(content.strip())<=10000,400,'周一日期或周报内容无效')
                now=int(time.time()*1000)
                db.execute('INSERT INTO submissions VALUES(?,?,?,?,?) ON CONFLICT(project_id,user_id,week) DO UPDATE SET content=excluded.content,updated_at=excluded.updated_at',(pid,user['id'],week,content.strip(),now))
                return {'ok':True,'week':week,'updatedAt':now},None
            if action == 'report' and method == 'GET':
                require(role=='lead',403,'仅负责人可查看对内周报')
                week=parse_qs(parsed.query).get('week',[''])[0]; require(week_ok(week),400,'周一日期无效')
                members=db.execute('SELECT u.id,u.name,m.role,s.content,s.updated_at FROM memberships m JOIN users u ON u.id=m.user_id LEFT JOIN submissions s ON s.project_id=m.project_id AND s.user_id=m.user_id AND s.week=? WHERE m.project_id=? AND u.active=1 ORDER BY u.name',(week,pid)).fetchall()
                rows=db.execute('SELECT * FROM tasks WHERE project_id=?',(pid,)).fetchall()
                return {'week':week,'members':[{'id':m['id'],'name':m['name'],'role':m['role'],'submitted':m['updated_at'] is not None,'content':m['content'] or '', 'updatedAt':m['updated_at'],'tasks':[task_data(t) for t in rows if t['owner_id']==m['id']]} for m in members]},None
        if len(parts)==4 and parts[:3]==['api','team','tasks'] and method=='PATCH':
            task=db.execute('SELECT * FROM tasks WHERE id=?',(parts[3],)).fetchone(); require(task,404,'任务不存在')
            role=self.membership(db,user['id'],task['project_id'])
            require(role=='lead' or task['owner_id']==user['id'],403,'只能更新自己的任务')
            b=self.read_json(); allowed={'status','log'} | ({'ownerId','title','desc','acceptance','priority','dueAt'} if role=='lead' else set())
            require(set(b)<=allowed,403,'无权修改这些字段')
            data=task_data(task); status=b.get('status',data['status'])
            require(status in ('todo','doing','review','done'),400,'状态无效')
            require(role=='lead' or status!='done' or data['status']=='done',403,'完成状态由负责人验收')
            data['status']=status
            for key in ('title','desc','acceptance','priority','dueAt'):
                if key in b:
                    require(isinstance(b[key],str) and len(b[key])<=5000,400,'字段无效')
                    data[key]=b[key]
            require(data.get('title','').strip() and data.get('priority') in ('high','mid','low'),400,'任务内容无效')
            owner=task['owner_id']
            if 'ownerId' in b:
                owner=b['ownerId']; require(isinstance(owner,str),400,'负责人无效')
                if owner: self.membership(db,owner,task['project_id'])
                owner=owner or None
            log=b.get('log',''); require(isinstance(log,str) and len(log)<=5000,400,'进展无效')
            now=int(time.time()*1000)
            if log.strip(): data['logs']=[{'id':id_for('log'),'at':dt.date.today().isoformat(),'text':log.strip(),'createdAt':now}]+data.get('logs',[])
            data['updatedAt']=now; data['ownerId']=owner or ''
            db.execute('UPDATE tasks SET owner_id=?,data=? WHERE id=?',(owner,json.dumps(data,ensure_ascii=False),task['id']))
            return {'task':data},None
        raise APIError(404,'接口不存在')

    def static_file(self, url):
        import mimetypes
        relative=unquote(url).lstrip('/')
        candidate=(self.server.static / relative).resolve()
        if not candidate.is_relative_to(self.server.static): return self.send_json(404,{'error':'不存在'})
        if not candidate.is_file(): candidate=self.server.static/'index.html'
        if not candidate.is_file(): return self.send_json(404,{'error':'前端尚未构建'})
        raw=candidate.read_bytes(); self.send_response(200)
        self.send_header('Content-Type',mimetypes.guess_type(candidate.name)[0] or 'application/octet-stream')
        self.send_header('Content-Length',str(len(raw))); self.send_header('X-Content-Type-Options','nosniff')
        self.end_headers(); self.wfile.write(raw)

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--db',default=os.environ.get('TEAM_DB','team-data/team.sqlite3'))
    sub=parser.add_subparsers(dest='cmd',required=True)
    serve=sub.add_parser('serve'); serve.add_argument('--host',default='127.0.0.1'); serve.add_argument('--port',type=int,required=True); serve.add_argument('--static',default='dist'); serve.add_argument('--secure-cookie',action='store_true')
    user=sub.add_parser('user'); user.add_argument('username'); user.add_argument('name'); user.add_argument('--admin',action='store_true')
    grant=sub.add_parser('grant'); grant.add_argument('project'); grant.add_argument('username'); grant.add_argument('role',choices=['lead','member'])
    backup=sub.add_parser('backup'); backup.add_argument('destination')
    restore=sub.add_parser('restore'); restore.add_argument('source'); restore.add_argument('destination')
    args=parser.parse_args()
    if args.cmd=='restore':
        require(not Path(args.destination).exists(),409,'目标已存在，拒绝覆盖')
        require(Path(args.source).is_file(),404,'备份不存在')
        source=connect(args.source)
        require(source.execute('PRAGMA integrity_check').fetchone()[0]=='ok',400,'备份损坏')
        tables={r[0] for r in source.execute("SELECT name FROM sqlite_master WHERE type='table'")}
        require({'users','projects','memberships','tasks','submissions'}<=tables,400,'不是团队备份')
        Path(args.destination).resolve().parent.mkdir(parents=True,exist_ok=True)
        with connect(args.destination) as target: source.backup(target); target.execute('DELETE FROM sessions')
        source.close(); print('已恢复到新文件（登录会话已清除）'); return
    init(args.db)
    if args.cmd=='user':
        import getpass
        pw=getpass.getpass('新密码（至少 12 字符）：'); require(len(pw)>=12,400,'密码太短')
        require(pw==getpass.getpass('再次输入：'),400,'两次密码不一致')
        salt=secrets.token_hex(16)
        with connect(args.db) as db: db.execute('INSERT INTO users VALUES(?,?,?,?,?,?,1)',(id_for('user'),args.username,args.name,salt,password_hash(pw,salt),int(args.admin)))
        print('账号已创建'); return
    if args.cmd=='grant':
        with connect(args.db) as db:
            u=db.execute('SELECT id FROM users WHERE username=? AND active=1',(args.username,)).fetchone(); require(u,404,'账号不存在')
            db.execute('INSERT INTO memberships VALUES(?,?,?) ON CONFLICT(project_id,user_id) DO UPDATE SET role=excluded.role',(args.project,u['id'],args.role))
        print('权限已保存'); return
    if args.cmd=='backup':
        require(not Path(args.destination).exists(),409,'备份目标已存在')
        Path(args.destination).resolve().parent.mkdir(parents=True,exist_ok=True)
        with connect(args.db) as src, connect(args.destination) as dest:
            src.backup(dest); dest.execute('DELETE FROM sessions')
            require(dest.execute('PRAGMA integrity_check').fetchone()[0]=='ok',400,'备份完整性检查失败')
        print('备份完成并通过完整性检查'); return
    if args.cmd=='serve':
        require(args.host in ('127.0.0.1','::1','localhost'),400,'服务必须绑定本机，通过 HTTPS 反代访问')
        print('团队服务监听 %s:%s' % (args.host,args.port),flush=True)
        TeamServer((args.host,args.port),args.db,args.static,args.secure_cookie).serve_forever()

if __name__=='__main__': main()
