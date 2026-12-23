from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase
from zipfile import ZipFile
from unittest.mock import patch
import json, uuid
from scripts.qa_snapshot_outbox import build

def scaffold(_, folder):
    folder.mkdir()
    fid=str(uuid.uuid4())
    (folder/'ids.json').write_text(json.dumps(dict(flow=fid)))
    with ZipFile(folder/'auto.zip','w') as z:
        z.writestr('Workflows/TD-QA-AutoRecovery-'+fid.upper()+'.json',json.dumps({
            'properties':{'definition':{'actions':{'Read_queue':{'inputs':{'host':{}}}}}}}))
        z.writestr('customizations.xml','<root><connectionreferences><ref><connectorid/><connectionreferencedisplayname/></ref></connectionreferences></root>')
        z.writestr('solution.xml','<Version>1.0.0.1</Version>')

class Outbox(TestCase):
    def setUp(self):
        temp=TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root=Path(temp.name)
        self.args=dict(request=str(uuid.uuid4()),name='TD-QA-PAGES-'+'a'*18,amount='48.25',
            previous='Travel Desk QA | TD-QA-PAGES-'+'b'*18+' | v1',message_id='<demo@example.invalid>',
            sender='fixture.one@'+'outlook.com',recipient='fixture.two@'+'outlook.com',
            outlook='a'*32,dataverse='b'*32,approved=True)
    def package(self,name,**kwargs):
        folder=self.root/name
        with patch('runpy.run_path',return_value=dict(build=scaffold,CONNECTION='shared_commondataserviceforapps')):
            build(None,folder,**{**self.args,**kwargs})
        with ZipFile(folder/'snapshot.zip') as z:
            n,=[x for x in z.namelist() if x.startswith('Workflows/')]
            return json.loads(z.read(n))['properties']['definition']
    def test_fail_closed(self):
        for bad in [dict(approved=False),dict(recipient=self.args['sender']),dict(amount='53.15'),
                    dict(version=2),dict(previous='Travel Desk QA | '+self.args['name']+' | v1'),dict(message_id='')]:
            with self.assertRaises(ValueError):
                self.package('blocked',**bad)
    def test_one_send_after_proof_and_claim(self):
        a=self.package('initial')
        b=self.package('recheck',recover=self.root/'initial')
        for flow in (a,b):
            raw=json.dumps(flow)
            self.assertEqual(raw.count('SendEmailV2'),1)
            self.assertIn("?['To']",raw)
            self.assertIn("?['InternetMessageId']",raw)
            self.assertNotIn("toRecipients",raw)
            self.assertNotIn('UpdateRecord',raw)
            self.assertEqual(flow['triggers']['Poll']['runtimeConfiguration']['concurrency']['runs'],1)
            self.assertIn('"retryPolicy": {"type": "none"}',raw)
        base=json.loads((self.root/'initial/outbox.json').read_bytes())
        ids=json.loads((self.root/'recheck/outbox.json').read_bytes())
        self.assertEqual(base,{k:ids[k] for k in base})
        for k in ('claim','recheck','queue','held','verified','accepted','duplicate'):
            self.assertIn(ids[k],json.dumps(b))
        with self.assertRaises(ValueError):
            self.package('drift',recover=self.root/'initial',outlook='c'*32)
