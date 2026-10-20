#!/usr/bin/env python3
"""Explicit, authenticated cleanup of a confirmed legacy seed identity. Never runs on startup."""
import argparse, getpass, http.cookiejar, json, urllib.request
p = argparse.ArgumentParser(description=__doc__)
p.add_argument('--origin', default='http://localhost:8088')
p.add_argument('--user-id', required=True, choices=['00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000002'])
p.add_argument('--email', required=True)
a = p.parse_args()
if not a.origin.startswith(('http://localhost:', 'http://127.0.0.1:', 'https://')):
    p.error('Use loopback HTTP or HTTPS')
print('Back up the database first. Review this identity and its owned/shared resources in the UI.')
print('This deletes owned documents (including Trash), owned workspaces and login access.')
print('It refuses mixed-ownership workspaces atomically. Existing collaborator content retains an anonymized actor.')
password = getpass.getpass('Current password for this exact legacy account: ')
opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
def request(path, method='GET', body=None):
    data = None if body is None else json.dumps(body).encode()
    with opener.open(urllib.request.Request(a.origin + '/api' + path, data=data, method=method, headers={'Origin': a.origin, 'Content-Type': 'application/json'})) as r:
        raw=r.read(); return json.loads(raw) if raw else None
user = request('/auth/login', 'POST', {'email': a.email, 'password': password})
if user['id'] != a.user_id or user['email'].lower() != a.email.strip().lower():
    raise SystemExit('Identity mismatch: nothing deleted.')
if input('Type the exact UUID to confirm deletion: ') != a.user_id:
    raise SystemExit('Cancelled: nothing deleted.')
request('/account', 'DELETE', {'password': password, 'confirmation': 'DELETE'})
print('Confirmed legacy identity deleted through normal transactional account cleanup.')
