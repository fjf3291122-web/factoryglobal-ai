"""Live HTTP acceptance against the isolated local fixture, no real business data."""
import json, urllib.request, urllib.error, http.cookiejar
BASE='http://127.0.0.1:31120'
class Client:
 def __init__(self): self.jar=http.cookiejar.CookieJar(); self.opener=urllib.request.build_opener(urllib.request.HTTPCookieProcessor(self.jar))
 def request(self,method,path,data=None):
  headers={'Origin':BASE} if method!='GET' else {}; body=None
  if data is not None: body=json.dumps(data).encode(); headers['Content-Type']='application/json'
  req=urllib.request.Request(BASE+path,data=body,headers=headers,method=method)
  try:
   with self.opener.open(req,timeout=10) as r: return r.status,json.load(r)
  except urllib.error.HTTPError as e: return e.code,json.load(e)
 def login(self,username):
  code,data=self.request('POST','/api/team/login',{'username':username,'password':'LocalTest-20261127-'+username}); assert code==200 and data['user']['username']==username
lead=Client(); member=Client(); anonymous=Client()
assert anonymous.request('GET','/api/team/projects')[0]==401
lead.login('test-lead');member.login('test-member')
assert [p['id'] for p in lead.request('GET','/api/team/projects')[1]['projects']]==['test-alpha']
assert {p['id'] for p in member.request('GET','/api/team/projects')[1]['projects']}=={'test-alpha','test-beta'}
assert lead.request('GET','/api/team/projects/test-beta/tasks')[0]==403
assert lead.request('GET','/api/team/projects/test-beta/report?week=2026-11-23')[0]==403
assert member.request('GET','/api/team/projects/test-alpha/report?week=2026-11-23')[0]==403
assert lead.request('PATCH','/api/team/tasks/test-task-beta',{'status':'doing'})[0]==403
assert member.request('PATCH','/api/team/tasks/test-task-alpha',{'ownerId':'test-lead'})[0]==403
assert member.request('PATCH','/api/team/tasks/test-task-alpha',{'status':'done'})[0]==403
status,body=member.request('PATCH','/api/team/tasks/test-task-alpha',{'status':'review','log':'本地验收：任务进度已更新'})
assert status==200 and body['task']['status']=='review'
status,report=lead.request('GET','/api/team/projects/test-alpha/report?week=2026-11-23'); a=next(m for m in report['members'] if m['id']=='test-member'); assert status==200 and not a['submitted'] and a['tasks'][0]['status']=='review'
assert member.request('POST','/api/team/projects/test-alpha/submission',{'week':'2026-11-23','content':'本地验收：本周已完成任务并提交验收'})[0]==200
status,report=lead.request('GET','/api/team/projects/test-alpha/report?week=2026-11-23'); a=next(m for m in report['members'] if m['id']=='test-member'); b=next(m for m in report['members'] if m['id']=='test-lead'); assert status==200 and a['submitted'] and not b['submitted'] and '本地验收' in a['content'] and a['tasks'][0]['status']=='review'
assert member.request('GET','/api/team/projects/test-beta/report?week=2026-11-23')[0]==200
print('PASS: 两账号登录、两项目列表隔离、跨项目及周报越权 403、成员字段/验收越权 403、任务更新、明确提交前后状态及负责人周报联动。')
