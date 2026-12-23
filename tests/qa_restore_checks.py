from pathlib import Path
from tempfile import TemporaryDirectory
from types import SimpleNamespace
import sys,unittest,json,hashlib
from uuid import uuid4
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
from qa_restore_steps import checkpoint,settings,inventory,restore_receipt

class StagedRestore(unittest.TestCase):
    def test_partial_and_foreign_journal(self):
        with TemporaryDirectory() as folder:
            journal=Path(folder)/'log'
            args=(journal,['target','actor'],['first','second'])
            self.assertEqual(checkpoint(*args,False),([],None))
            with journal.open('a') as f:f.write('begin first\nverified first\nbegin second\n')
            self.assertEqual(checkpoint(*args,True),(['first'],'second'))
            self.assertRaises(ValueError,checkpoint,journal,['other'],args[2],True)
            with journal.open('a') as f:f.write('begin first\n')
            self.assertRaises(ValueError,checkpoint,*args,True)

    def test_target_settings(self):
        template={'ConnectionReferences':[dict(LogicalName='test',ConnectorId='provider',ConnectionId='old')],
                  'EnvironmentVariables':[dict(SchemaName='td_limit',Value='source')]}
        cfg=dict(variables={'td_limit':'100'},connections={'test':dict(connector='provider',id='new',verified=True)})
        self.assertEqual(settings(template,cfg)['EnvironmentVariables'][0]['Value'],'100')
        cfg['connections']['test']['id']='old'
        self.assertRaises(ValueError,settings,template,cfg)

    def test_foreign_row_and_incomplete_inventory(self):
        from travel_recovery import TABLES
        table=TABLES[0]
        for payload in [{'value':[{table+'id':str(uuid4())}]},{'value':[],'@odata.nextLink':'next'}]:
            self.assertRaises(ValueError,inventory,lambda *a,**k:payload,{table:'rows'},set())

    def test_receipt_resume_requires_acl_and_hash(self):
        with TemporaryDirectory() as temp:
            base=Path(temp)
            for d in ('index','sharepoint'):(base/d).mkdir()
            v=b'synthetic'
            name='TravelDesk-QA-SYNTHETIC.txt'
            (base/'sharepoint'/name).write_bytes(v)
            (base/'index/receipt.json').write_text(json.dumps(dict(item=1,file=name,sha256=hashlib.sha256(v).hexdigest())))
            cfg=dict(site='https://fixture.sharepoint.com/sites/test',library='TravelDeskQA',uniqueAclReviewed=True,
                     newSiteApproved=True,sourceSite='https://source.invalid',resumeReceipt=True)
            state={'Id':72,'HasUniqueRoleAssignments':False}
            def read(method,url):
                self.assertEqual(method,'GET')
                return SimpleNamespace(json=lambda:state,content=v)
            self.assertRaises(ValueError,restore_receipt,base,cfg,read)
            state['HasUniqueRoleAssignments']=True
            self.assertEqual(restore_receipt(base,cfg,read),{'1':72})
            (base/'sharepoint'/name).write_bytes(b'changed')
            self.assertRaises(ValueError,restore_receipt,base,cfg,read)

if __name__=='__main__':unittest.main()
