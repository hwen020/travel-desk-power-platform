"""Build isolated PAC fixtures and independent FetchXML checks. No network access."""
import argparse
from datetime import datetime, timezone
import json
from pathlib import Path
from uuid import uuid4
import xml.etree.ElementTree as ET
from zipfile import ZipFile, ZIP_DEFLATED


def build(folder):
    folder.mkdir(exist_ok=False)
    schema = ET.parse(Path(__file__).resolve().parents[1] / 'data/migration-package/data_schema.xml').getroot()
    data = ET.Element('entities', timestamp=datetime.now(timezone.utc).isoformat())
    tables = {}
    for e in list(schema):
        name = e.get('name')
        if name not in ('td_expenseitem', 'td_travelrequest'):
            schema.remove(e)
            continue
        tables[name] = ET.SubElement(ET.SubElement(data, 'entity', name=name,
                                                    displayname=e.get('displayname')), 'records')

    def add(table, **values):
        key = str(uuid4())
        record = ET.SubElement(tables[table], 'record', id=key)
        for name, value in [(table+'id', key), *values.items()]:
            field = ET.SubElement(record, 'field', name=name, value=str(value))
            if table == 'td_expenseitem' and name == 'td_travelrequestid':
                field.attrib.update(lookupentity='td_travelrequest', lookupentityname=value)
        return key

    prefix = 'TD-QA-EXP-' + uuid4().hex[:10].upper()
    fixtures = []
    for suffix, amounts in [('L', [125]*500+[731]), ('X', [98765]), ('Z', [])]:
        number = prefix+'-'+suffix
        parent = add('td_travelrequest', td_name=number, td_status=795710000,
                     td_submissionversion=0, td_destination='Synthetic boundary',
                     td_businesspurpose='Isolated expense read verification', td_estimatedamount=1000,
                     td_startdate='2027-01-12T00:00:00Z', td_enddate='2027-01-13T00:00:00Z')
        for i, cents in enumerate(amounts):
            add('td_expenseitem', td_name=f'{number}-{i+1:04d}', td_travelrequestid=parent,
                td_amount=f'{cents//100}.{cents%100:02d}', td_expensedate='2027-01-12T00:00:00Z')
        fixtures.append(dict(id=parent, number=number, count=len(amounts), cents=sum(amounts)))
    with ZipFile(folder/'fixtures.zip', 'x', ZIP_DEFLATED) as archive:
        for name, root in [('data.xml', data), ('data_schema.xml', schema)]:
            archive.writestr(name, ET.tostring(root, encoding='utf-8'))
    (folder/'manifest.json').write_text(json.dumps(fixtures, indent=2), encoding='utf8')
    ids = ''.join('<value>'+f['id']+'</value>' for f in fixtures)
    scope = f'<filter><condition attribute="td_travelrequestid" operator="in">{ids}</condition></filter>'
    checks = {
        'parents': '<fetch><entity name="td_travelrequest"><attribute name="td_name"/><attribute name="td_status"/><attribute name="td_submissionversion"/><attribute name="td_travelrequestid"/><attribute name="td_lastflowrunid"/>'+scope+'</entity></fetch>',
        'sum': '<fetch aggregate="true"><entity name="td_expenseitem"><attribute name="td_travelrequestid" groupby="true" alias="parent"/><attribute name="transactioncurrencyid" groupby="true" alias="currency"/><attribute name="td_expenseitemid" aggregate="count" alias="rows"/><attribute name="td_amount" aggregate="sum" alias="total"/>'+scope+'</entity></fetch>',
        'collision': f'<fetch aggregate="true"><entity name="td_travelrequest"><attribute name="td_travelrequestid" aggregate="count" alias="collisions"/><filter type="or"><condition attribute="td_name" operator="begins-with" value="{prefix}"/><condition attribute="td_travelrequestid" operator="in">{ids}</condition></filter></entity></fetch>'
    }
    for name, query in checks.items():
        (folder/(name+'.xml')).write_text(query, encoding='utf8')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('new_private_folder', type=Path)
    build(parser.parse_args().new_private_folder)
