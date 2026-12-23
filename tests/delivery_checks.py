"""No network. Verify the new QA tooling with isolated synthetic identifiers."""
from pathlib import Path
from tempfile import TemporaryDirectory
import json
import runpy
import unittest
from uuid import uuid4
from zipfile import ZipFile
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[1]


def script(name):
    return runpy.run_path(str(ROOT/'scripts'/name))


class DeliveryChecks(unittest.TestCase):
    def test_dictionary(self):
        text=(ROOT/'docs/DATA_MODEL_GUIDE.md').read_text(encoding='utf8')
        count=0
        for path in (ROOT/'src/solution/src/Entities').glob('td_*/Entity.xml'):
            section=text.split('## '+path.parent.name+'\n',1)[1].split('\n## ',1)[0]
            for field in ET.parse(path).findall('.//attributes/attribute'):
                name=field.findtext('LogicalName')
                row,=[r for r in section.splitlines() if r.startswith('| "'+name+'" |')]
                self.assertIn('| '+field.findtext('Type')+' | '+field.findtext('RequiredLevel')+' |',row)
                count+=1
        self.assertEqual(count,66)

    def test_role_delta_fails_closed(self):
        with TemporaryDirectory() as tmp:
            d=Path(tmp)
            pilot=d/'pilot'
            script('build-qa-security.py')['create'](pilot)
            for file in list((pilot/'Roles').glob('*.xml')):
                role=ET.parse(file).getroot()
                ET.SubElement(role,'IsAutoAssigned').text='0'
                ET.ElementTree(role).write(file.with_name(role.get('name')+'.xml'))
                file.unlink()
            verify=script('verify-qa-security.py')['verify']
            logs=[d/'systemuserroles.log',d/'teamroles.log']
            for log in logs:
                log.write_text('Connected as QA\nConnected to... TravelDesk-Dev\nNo results returned.\n')
            self.assertFalse(verify(pilot,logs))
            rolefile=next((pilot/'Roles').glob('*.xml'))
            r=ET.parse(rolefile)
            ET.SubElement(r.find('RolePrivileges'),'RolePrivilege',name='prvWriteSharePointData',level='Global')
            r.write(rolefile)
            self.assertTrue(verify(pilot,logs))
            self.assertIn('missing user or team query',verify(pilot,logs[:1]))

    def test_no_email_or_mutating_parent(self):
        worker=script('build-qa-auto-recovery.py')
        with TemporaryDirectory() as tmp:
            d=Path(tmp)
            ref='shared_commondataserviceforapps'
            host=dict(connectionName=ref)
            flow={'properties':{'connectionReferences':{ref:{}},'definition':{'triggers':{'test':{'inputs':{'host':host}}}}}}
            with ZipFile(d/'seed.zip','w') as z:
                z.writestr('[Content_Types].xml','')
                z.writestr('Workflows/TD-QA-LinkedApproval-test.json',json.dumps(flow))
                z.writestr('solution.xml','<x><SolutionManifest><UniqueName>TravelDeskQALowApproval</UniqueName><LocalizedNames><LocalizedName/></LocalizedNames><Version>1.0.0.8</Version><RootComponents><RootComponent type="29" id="1"/></RootComponents><MissingDependencies/></SolutionManifest></x>')
                z.writestr('customizations.xml','<x><Workflows><Workflow WorkflowId="1"><JsonFileName/><LocalizedNames><LocalizedName/></LocalizedNames></Workflow></Workflows><connectionreferences><ref><connectionreferencedisplayname>QA</connectionreferencedisplayname><connectorid>/'+ref+'</connectorid></ref></connectionreferences></x>')
            worker['build'](d/'seed.zip',d/'q')
            worker['scheduled'](d/'q')
            with ZipFile(d/'q/scheduled.zip') as z:
                payload=json.loads(z.read(next(k for k in z.namelist() if k.startswith('Workflows/'))))
            flow=payload['properties']['definition']
            self.assertEqual(flow['triggers']['Poll']['runtimeConfiguration']['concurrency']['runs'],1)
            branch=flow['actions']['Validate']['actions']['First_delivery']
            self.assertIn('Find_audit',branch['else']['actions'])
            recovery=branch['actions']['Only_known_absence']
            self.assertEqual(recovery['expression']['equals'][1],404)
            self.assertEqual(recovery['actions']['Internal_receipt']['runAfter'],{'Retry_check':['Succeeded']})
            def visit(obj):
                if not isinstance(obj,dict):
                    return
                if obj.get('type')=='OpenApiConnection':
                    self.assertEqual(obj['inputs']['parameters']['entityName'],'td_auditlogs')
                    self.assertIn(obj['inputs']['host']['operationId'],['GetItem','ListRecords','CreateRecord'])
                    self.assertEqual(obj['inputs']['host']['connectionName'],ref)
                for child in obj.values():
                    visit(child)
            visit(flow)
            with ZipFile(d/'q/queue.zip') as z:
                self.assertIn(('QA_AUTO_QUEUE_'+json.loads((d/'q/ids.json').read_bytes())['queue']).encode(),z.read('data.xml'))
            sender=script('build-qa-personal-mail.py')['build']
            sender(d/'seed.zip',d/'m','fixture' + chr(64) + 'outlook.com',uuid4().hex)
            ids=json.loads((d/'m/ids.json').read_bytes())
            with ZipFile(d/'m/mail-intent.zip') as z:
                self.assertIn(('QA_MAIL_QUEUE_'+ids['queue']).encode(),z.read('data.xml'))
                self.assertNotIn(b'QA_AUTO_QUEUE',z.read('data.xml'))
            with ZipFile(d/'m/personal.zip') as z:
                body=z.read(next(k for k in z.namelist() if k.startswith('Workflows/')))
                self.assertEqual(body.count(b'SendEmailV2'),1)
                self.assertNotIn(b'shared_office365',body)
                retry=json.loads(body)['properties']['definition']['actions']['Validate']['actions']['First_delivery']['actions']['Only_known_absence']['actions']
                self.assertEqual(retry['Send_once']['inputs']['retryPolicy'],{'type':'none'})
                self.assertEqual(retry['Hold_unknown']['runAfter'],{'Send_once':['Failed','TimedOut']})

    def test_readonly_lookup_and_scope(self):
        build=script('qa-business-read.py')['build']
        employee,request=str(uuid4()),str(uuid4())
        marker="startsWith(body('Boundary_parent')?['td_name'],'TD-QA-EXP-')"
        before="@and(equals(triggerOutputs()?['headers']?['x-ms-user-email'],'synthetic'),or(equals(triggerBody()?['text'],'expense-total|test'),false))"
        parent={'inputs':{'parameters':{'$select':'td_name'}}}
        valid={'expression':marker,'actions':{'field':"@last(split(triggerBody()?['text'],'|'))"}}
        checks={'Exact_request':{'expression':'@equals(1,1)'},
                'Boundary_authorized':{'expression':before,'actions':{
                    'Boundary_parent':parent, 'Boundary_valid_parent':valid}}}
        steps={'Submit_if_requested':{},'Validate':{'actions':checks},'Respond':{'inputs':{'body':{}}}}
        template={'properties':{'definition':{'actions':steps},'connectionReferences':{
            'ds':{'impersonation':{'source':'invoker'}}}}}
        with TemporaryDirectory() as tmp:
            d=Path(tmp)
            name='Workflows/TD-QA-PolicyValidation-test.json'
            with ZipFile(d/'in.zip','w') as z:
                z.writestr('solution.xml','<UniqueName>TravelDeskQAPolicyRuntime</UniqueName><Version>1.0.0.14</Version>')
                z.writestr(name,json.dumps(template))
            build(d/'in.zip',employee,request,'TD-'+'a'*24,d/'out.zip')
            with ZipFile(d/'out.zip') as z:
                items=json.loads(z.read(name))['properties']['definition']['actions']
            self.assertNotIn('Submit_if_requested',items)
            b=items['Validate']['actions']['Boundary_authorized']
            self.assertNotIn(',@',b['expression'])
            self.assertEqual(b['expression'].count('x-ms-user-email'),2)
            self.assertIn('_td_employeeid_value',b['actions']['Boundary_parent']['inputs']['parameters']['$select'])
            check=b['actions']['Boundary_valid_parent']
            self.assertIn(employee,check['expression'])
            self.assertIn(request,check['expression'])
            self.assertEqual(check['actions']['field'],"@body('Boundary_parent')?['td_travelrequestid']")

    def test_limits_from_schema(self):
        schema=ET.parse(ROOT/'src/solution/src/Entities/td_travelrequest/Entity.xml')
        length=int(schema.findtext(".//attribute[@PhysicalName='td_name']/MaxLength"))
        script_text=(ROOT/'scripts/layout-business-qa.py').read_text(encoding='utf-8-sig')
        self.assertIn("18),Employee:varCurrentEmployee",script_text)
        self.assertLessEqual(len('TD-QA-PAGES-')+18,length)
        self.assertEqual(script_text.count('yyyy-mm-dd'),2)

    def test_invalid_scope_rejected(self):
        build=script('qa-business-read.py')['build']
        with self.assertRaises(ValueError):
            build('missing',str(uuid4()),str(uuid4()),'not an authorized draft','unused')


if __name__=='__main__':
    unittest.main()
