"""Offline team API tests: no listeners, external services or existing data."""
import concurrent.futures
import hashlib
import io
import json
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace
from urllib.parse import urlparse

import team_share as app

class Headers(dict):
    def get_content_type(self): return 'application/json'

class OfflineTeamTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.db = str(Path(self.tmp.name) / 'team.db')
        app.init(self.db)
        with app.connect(self.db) as db:
            for uid in ('lead', 'alice', 'bob'):
                salt = '01' * 16
                db.execute('INSERT INTO users VALUES(?,?,?,?,?,?,1)', (uid, uid, uid, salt, app.password_hash('long password 123',salt), int(uid=='lead')))
            db.executemany('INSERT INTO projects VALUES(?,?)', [('one','项目一'),('two','项目二')])
            db.executemany('INSERT INTO memberships VALUES(?,?,?)', [('one','lead','lead'),('one','alice','member'),('two','lead','lead'),('two','bob','member')])
            for uid in ('lead','alice','bob'):
                db.execute('INSERT INTO sessions VALUES(?,?,?)',(hashlib.sha256(uid.encode()).hexdigest(),uid,9999999999))
            for pid,owner in [('one','alice'),('two','bob')]:
                task={'id':pid+'task','projectId':pid,'ownerId':owner,'title':'任务','status':'todo','priority':'mid','logs':[]}
                db.execute('INSERT INTO tasks VALUES(?,?,?,?)',(task['id'],pid,owner,json.dumps(task)))

    def tearDown(self): self.tmp.cleanup()

    def call(self, method, path, uid, data=None):
        handler=app.Handler.__new__(app.Handler)
        raw=json.dumps(data or {}).encode()
        handler.command=method; handler.path=path; handler.rfile=io.BytesIO(raw)
        handler.headers=Headers({'Cookie':'team_session='+uid,'Content-Length':str(len(raw))})
        handler.server=SimpleNamespace(secure=False,attempts={})
        handler.client_address=('127.0.0.1',12345)
        with app.connect(self.db) as db:
            if method in ('POST','PATCH'): db.execute('BEGIN IMMEDIATE')
            return handler.route(db,urlparse(path))[0]

    def test_isolation_submit_and_report(self):
        self.assertEqual([x['id'] for x in self.call('GET','/api/team/projects','alice')['projects']],['one'])
        with self.assertRaises(app.APIError) as forbidden:
            self.call('GET','/api/team/projects/two/tasks','alice')
        self.assertEqual(forbidden.exception.status,403)
        with self.assertRaises(app.APIError): self.call('PATCH','/api/team/tasks/twotask','alice',{'status':'doing'})
        with self.assertRaises(app.APIError): self.call('GET','/api/team/projects/one/report?week=2026-11-23','alice')
        self.call('PATCH','/api/team/tasks/onetask','alice',{'status':'review','log':'已完成初稿'})
        before=self.call('GET','/api/team/projects/one/report?week=2026-11-23','lead')
        self.assertFalse(next(m for m in before['members'] if m['id']=='alice')['submitted'])
        self.call('POST','/api/team/projects/one/submission','alice',{'week':'2026-11-23','content':'本周提交'})
        after=self.call('GET','/api/team/projects/one/report?week=2026-11-23','lead')
        alice=next(m for m in after['members'] if m['id']=='alice')
        self.assertTrue(alice['submitted']); self.assertEqual(alice['content'],'本周提交')
        self.assertEqual(alice['tasks'][0]['status'],'review')

    def test_concurrent_logs_survive(self):
        with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
            futures=[pool.submit(self.call,'PATCH','/api/team/tasks/onetask','alice',{'log':text}) for text in ('甲','乙')]
            for f in futures: f.result()
        task=self.call('GET','/api/team/projects/one/tasks','alice')['tasks'][0]
        self.assertEqual({x['text'] for x in task['logs']},{'甲','乙'})

    def test_backup_restore_and_closed_connections(self):
        backup=str(Path(self.tmp.name)/'backup.db'); restored=str(Path(self.tmp.name)/'restored.db')
        with app.connect(self.db) as src, app.connect(backup) as dst:
            src.backup(dst); dst.execute('DELETE FROM sessions')
        with app.connect(backup) as src, app.connect(restored) as dst: src.backup(dst)
        with app.connect(restored) as db:
            self.assertEqual(db.execute('PRAGMA integrity_check').fetchone()[0],'ok')
            self.assertEqual(db.execute('SELECT count(*) FROM tasks').fetchone()[0],2)
            self.assertEqual(db.execute('SELECT count(*) FROM sessions').fetchone()[0],0)
        # Windows cannot unlink a database while leaked SQLite handles remain.
        Path(restored).unlink()

if __name__=='__main__': unittest.main()
