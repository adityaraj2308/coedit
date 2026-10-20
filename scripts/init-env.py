#!/usr/bin/env python3
"""Create local-only secrets without overwriting existing configuration."""
from pathlib import Path
import secrets, os
root=Path(__file__).resolve().parent.parent
path=root/'.env'
if path.exists():
    print('.env already exists; left unchanged.')
else:
    values={'DB_PASSWORD':secrets.token_urlsafe(32),'JWT_SECRET':secrets.token_urlsafe(48),'GRAFANA_PASSWORD':secrets.token_urlsafe(18),'APP_ORIGIN':'http://localhost:8088','COOKIE_SECURE':'false'}
    fd=os.open(path,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600)
    with os.fdopen(fd,'w') as f:f.write(''.join(f'{k}={v}\n' for k,v in values.items()))
    print('Created .env. Register and verify your account through local Mailpit.')
