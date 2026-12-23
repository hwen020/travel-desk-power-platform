import json,sys,tempfile,unittest
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from uuid import uuid4
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
from qa_mail_ledger import prepare,record

class MailLedger(unittest.TestCase):
    def setUp(self):
        key=str(uuid4())
        self.row=dict(id=key,name='TD-QA-PAGES-'+'a'*18,currency='USD',cents=4825,status='Pending Manager',version=1,synthetic=True)
        self.audit=dict(event='QA_POLICY_SUBMISSION_SNAPSHOT',key=key,request=key,cents=4825,draftVersion=0)
        self.msg=prepare(self.row,self.audit)

    def test_scope(self):
        self.assertIn('USD 48.25',self.msg['body'])
        for patch in [dict(name='other'),dict(synthetic=False),dict(cents=5315),dict(status='Approved'),dict(version=2)]:
            self.assertRaises(ValueError,prepare,{**self.row,**patch},self.audit)
        self.assertRaises(ValueError,prepare,self.row,{**self.audit,'request':str(uuid4())})

    def test_durable_claim(self):
        with tempfile.TemporaryDirectory() as d:
            p=Path(d)/'ledger.sqlite'
            record(p,self.msg,'queued','readback')
            self.assertRaises(ValueError,record,p,{**self.msg,'body':'changed'},'attempted','mismatch')
            def attempt(i):
                try:record(p,self.msg,'attempted','transport')
                except ValueError:return False
                return True
            with ThreadPoolExecutor(2) as pool:self.assertEqual(sum(pool.map(attempt,range(2))),1)
            record(p,self.msg,'received','recipient readback')
            self.assertFalse(attempt(2))

    def test_hold_does_not_retry(self):
        with tempfile.TemporaryDirectory() as d:
            p=Path(d)/'ledger.sqlite'
            for step in ['queued','attempted','hold']:record(p,self.msg,step,'fixture')
            self.assertRaises(ValueError,record,p,self.msg,'attempted','retry')
