"""No-listener integration checks for authorization and backup restore."""
import importlib.util, json, tempfile, unittest, subprocess, sys
from pathlib import Path
from types import SimpleNamespace
from urllib.parse import urlparse
spec=importlib.util.spec_from_file_location('team_share', Path(__file__).with_name('team_share.py'))
s=importlib.util.module_from_spec(spec); spec.loader.exec_module(s)
class Fake(s.Handler):
    def __init__(self, method, body=None, cookie=''):
        self.command=method; self.body=body or {}; self.headers={'Cookie':cookie}; self.client_address=('127.0.0.1',1); self.server=SimpleNamespace(attempts={},secure=False)
    def read_json(self): return self.body
    def log_message(self,*args): pass
class Integration(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory(); self.path=Path(self.tmp.name)/'db.sqlite'; s.init(self.path)
        with s.connect(self.path) as d:
            for id,name in [('lead','负责人'),('alice','甲'),('bob','乙')]:
                salt='00'*16; d.execute('INSERT INTO users VALUES(?,?,?,?,?,?,1)',(id,id,name,salt,s.password_hash('secret-password',salt),id=='lead'))
            for pid in ['project-a','project-b']: d.execute('INSERT INTO projects VALUES(?,?)',(pid,pid))
            for pid,uid,role in [('project-a','lead','lead'),('project-a','alice','member'),('project-b','bob','lead')]: d.execute('INSERT INTO memberships VALUES(?,?,?)',(pid,uid,role))
            for pid,uid in [('project-a','alice'),('project-b','bob')]:
                data={'id':'task-'+uid,'projectId':pid,'ownerId':uid,'title':'任务-'+uid,'status':'todo','priority':'mid','logs':[]}
                d.execute('INSERT INTO tasks VALUES(?,?,?,?)',(data['id'],pid,uid,json.dumps(data)))
        self.cookies={}
        for uid in ['lead','alice','bob']:
            _, headers=self.call(None,'POST','/api/team/login',{'username':uid,'password':'secret-password'})
            self.cookies[uid]=headers['Set-Cookie'].split(';')[0]
    def tearDown(self): self.tmp.cleanup()
    def call(self,uid,method,path,body=None):
        f=Fake(method,body,self.cookies.get(uid,'') if uid else '')
        with s.connect(self.path) as d: return f.route(d,urlparse(path))
    def test_identity_permissions_and_report(self):
        data,_=self.call('alice','GET','/api/team/projects'); self.assertEqual([p['id'] for p in data['projects']],['project-a'])
        data,_=self.call('alice','GET','/api/team/projects/project-a/tasks'); self.assertEqual([t['id'] for t in data['tasks']],['task-alice'])
        for method,path,body in [('GET','/api/team/projects/project-b/tasks',None),('GET','/api/team/projects/project-a/report?week=2026-11-23',None),('PATCH','/api/team/tasks/task-bob',{'status':'doing'}),('PATCH','/api/team/tasks/task-alice',{'ownerId':'bob'})]:
            with self.assertRaises(s.APIError) as e: self.call('alice',method,path,body)
            self.assertEqual(e.exception.status,403)
        self.call('alice','PATCH','/api/team/tasks/task-alice',{'status':'review','log':'已提交验收'})
        data,_=self.call('lead','GET','/api/team/projects/project-a/report?week=2026-11-23'); a=next(m for m in data['members'] if m['id']=='alice'); self.assertFalse(a['submitted']); self.assertEqual(a['tasks'][0]['status'],'review')
        self.call('alice','POST','/api/team/projects/project-a/submission',{'week':'2026-11-23','content':'本周已提交验收'})
        data,_=self.call('lead','GET','/api/team/projects/project-a/report?week=2026-11-23'); a=next(m for m in data['members'] if m['id']=='alice'); self.assertTrue(a['submitted']); self.assertEqual(a['content'],'本周已提交验收')
    def test_backup_restore(self):
        self.call('alice','POST','/api/team/projects/project-a/submission',{'week':'2026-11-23','content':'恢复验证'})
        backup=Path(self.tmp.name)/'backup.sqlite'; restored=Path(self.tmp.name)/'restore.sqlite'; script=str(Path(s.__file__))
        for args in [['--db',str(self.path),'backup',str(backup)],['restore',str(backup),str(restored)]]:
            result=subprocess.run([sys.executable,script,*args],capture_output=True,text=True); self.assertEqual(result.returncode,0,result.stderr)
        with s.connect(restored) as d:
            self.assertEqual(d.execute('PRAGMA integrity_check').fetchone()[0],'ok'); self.assertEqual(d.execute('SELECT content FROM submissions').fetchone()[0],'恢复验证'); self.assertEqual(d.execute('SELECT COUNT(*) FROM sessions').fetchone()[0],0)
if __name__=='__main__': unittest.main()
