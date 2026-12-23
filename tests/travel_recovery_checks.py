import unittest, tempfile, sys, sqlite3
from pathlib import Path
from uuid import uuid4
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
import travel_recovery as tr
import restore_travel as restore

class Recovery(unittest.TestCase):
    def test_changed_and_added_files(self):
        with tempfile.TemporaryDirectory() as td:
            root=Path(td)
            p=root/'a'
            p.write_bytes(b'one')
            tr.write(root/'manifest.json',tr.files(root))
            tr.verify(root)
            p.write_bytes(b'two')
            self.assertRaises(ValueError,tr.verify,root)
            p.write_bytes(b'one')
            (root/'extra').touch()
            self.assertRaises(ValueError,tr.verify,root)

    def test_duplicate_names_do_not_merge(self):
        a,b=str(uuid4()),str(uuid4())
        spec={'t':{'name':{'type':'string'},'parent':{'type':'entityreference','lookupType':'t'}}}
        rows={'t':{a:{'name':'same'},b:{'name':'same','parent':a}}}
        self.assertEqual(tr.replay(spec,rows),[('t',b,'parent','t',a)])
        del rows['t'][a]
        self.assertRaises(sqlite3.IntegrityError,tr.replay,spec,rows)

    def test_fail_closed(self):
        src=dict(url='https://source.invalid',organization=str(uuid4()))
        flags='migrationApproved allAutomationsDisabled dataTransferApproved targetUSDVerified roleReviewComplete'.split()
        cfg=dict(url='https://fixture.crm.dynamics.com',organization=str(uuid4()),environmentType='Sandbox',**dict.fromkeys(flags,True))
        self.assertEqual(restore.validate_target(src,cfg),cfg['url'])
        for key in flags:self.assertRaises(ValueError,restore.validate_target,src,{**cfg,key:False})
        for change in [dict(organization=src['organization'].upper()),dict(environmentType='Production'),dict(url=cfg['url']+'/other')]:
            self.assertRaises(ValueError,restore.validate_target,src,{**cfg,**change})
        self.assertRaises(ValueError,restore.validate_target,dict(src,url=cfg['url']+'/'),cfg)

    def test_mapping_required(self):
        for field in ['td_email','td_sharepointitemid']:
            self.assertRaises(KeyError,restore.materialize,{'t':{field:{'type':'string'}}},[('t','k',{field:'1'})],{},{},{'identityMap':{},'receiptItemIds':{}})

    def test_types(self):
        for typ,value in [('bool','yes'),('datetime','2026-02-29'),('money','NaN')]:
            self.assertRaises(ValueError,restore.converted,typ,value)

class AuditReadback(unittest.TestCase):
    def test_one_export_layer_only(self):
        for value in ['{&quot;v&quot;:0}', '{&quot;v&quot;:}', '{&quot;a&quot;:&quot;&amp;&quot;}']:
            self.assertEqual(restore.audit_text(value),value.replace('&quot;', '"'))
        for value in ['literal &quot;', '{"v":"&quot;"}','{&amp;quot;v&amp;quot;:0}']:
            self.assertEqual(restore.audit_text(value),value)

    def test_only_audit_newvalue(self):
        fields={'td_newvalue':{'type':'string'},'td_oldvalue':{'type':'string'}}
        raw='{&quot;x&quot;:1}'
        rows=[(table,'k',dict.fromkeys(fields,raw)) for table in ('td_auditlog','td_other')]
        data=restore.materialize({t:fields for t,_,_ in rows},rows,{},{},{})
        self.assertEqual(data[0][2]['td_newvalue'],'{"x":1}')
        self.assertEqual(data[0][2]['td_oldvalue'],raw)
        self.assertEqual(data[1][2]['td_newvalue'],raw)
