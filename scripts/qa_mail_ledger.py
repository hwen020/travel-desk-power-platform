"""Operator-assisted QA mail ledger. Never sends mail or changes a business row."""
from contextlib import closing
import hashlib,json,sqlite3,re
from uuid import UUID

def prepare(request, audit):
    key=str(UUID(request['id']))
    name=request['name']
    version=request['version']
    cents=request['cents']
    if not (request['synthetic'] is True and re.fullmatch(r'TD-QA-PAGES-[a-f0-9]{18}',name)
            and request['currency']=='USD' and request['status']=='Pending Manager'
            and type(version) is int and version==1 and type(cents) is int and cents>0
            and audit['event']=='QA_POLICY_SUBMISSION_SNAPSHOT' and audit['key']==key
            and audit['request']==key and audit['cents']==cents and audit['draftVersion']==0):
        raise ValueError('Inconsistent request and submission evidence')
    return dict(key=key+'-v1-pending-manager',subject=f'Travel Desk QA | {name} | v{version}',
                body=f"{name} | USD {cents//100}.{cents%100:02d} | {request['status']} | v{version} | No action required.")

def record(db,notice,step,proof):
    key=notice['key']
    digest=hashlib.sha256(json.dumps(notice,sort_keys=True).encode()).hexdigest()
    transitions={'queued':None,'attempted':'queued','received':'attempted','hold':'attempted'}
    if step not in transitions or not proof:raise ValueError('Missing evidence')
    with closing(sqlite3.connect(db,timeout=10)) as con, con:
        con.execute('CREATE TABLE IF NOT EXISTS events(k TEXT,digest TEXT,step TEXT,proof TEXT,ts TEXT DEFAULT CURRENT_TIMESTAMP,PRIMARY KEY(k,step))')
        con.execute('BEGIN IMMEDIATE')
        latest=con.execute('SELECT digest,step FROM events WHERE k=? ORDER BY rowid DESC LIMIT 1',(key,)).fetchone()
        if (latest and latest[0]!=digest) or (latest[1] if latest else None)!=transitions[step]:
            raise ValueError('Duplicate, altered or ambiguous intent')
        con.execute('INSERT INTO events(k,digest,step,proof) VALUES(?,?,?,?)',(key,digest,step,proof))
