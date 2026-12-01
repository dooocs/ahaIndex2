"""Update the production bucket's directory index and error document in place."""
import subprocess
import tempfile
from pathlib import Path
from xml.etree import ElementTree as ET

BUCKET = 'amazingindex'
DESIRED = {
    'IndexDocument': {'Suffix': 'index.html', 'SupportSubDir': 'true'},
    'ErrorDocument': {'Key': '404.html', 'HttpStatus': '404'},
}


def configure(root):
    if root.tag != 'WebsiteConfiguration':
        raise ValueError('Unexpected OSS website configuration response')
    changed = False
    for name, fields in DESIRED.items():
        section = root.find(name)
        if section is None:
            section = ET.SubElement(root, name)
        for key, value in fields.items():
            field = section.find(key)
            if field is None:
                field = ET.SubElement(section, key)
            if field.text != value:
                field.text = value
                changed = True
    return changed


def read_config():
    xml = subprocess.check_output(['ossutil', 'api', 'get-bucket-website', '--bucket', BUCKET, '--quiet', '--output-format', 'raw'])
    return ET.fromstring(xml)


def main():
    root = read_config()
    if not configure(root):
        print('Directory index and error document are already configured.')
        return
    with tempfile.TemporaryDirectory() as directory:
        config = Path(directory) / 'website.xml'
        ET.ElementTree(root).write(config, encoding='utf-8', xml_declaration=True)
        subprocess.run(['ossutil', 'api', 'put-bucket-website', '--bucket', BUCKET,
                        '--website-configuration', config.as_uri()], check=True)
    if configure(read_config()):
        raise RuntimeError('OSS did not retain the requested website settings')
    print('Verified the directory index and HTTP 404 document.')


if __name__ == '__main__':
    main()
