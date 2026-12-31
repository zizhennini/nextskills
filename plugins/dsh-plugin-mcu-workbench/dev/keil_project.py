"""Discover a trusted local MDK project and prepare an isolated build."""
from pathlib import Path
import json,os,shutil,sys
import xml.etree.ElementTree as ET

def discover(source):
    base=Path(source).resolve(strict=True)
    projects=[base] if base.is_file() else [p for p in base.rglob('*.uvprojx') if '.local' not in p.relative_to(base).parts]
    if len(projects)!=1:raise ValueError('请用 CW32_PROJECT 指定唯一 .uvprojx 文件')
    project=projects[0]
    xml=ET.parse(project)
    if any((e.text or '').strip()=='1' for e in xml.iter() if e.tag.startswith('RunUserProg')):
        raise ValueError('不运行自定义构建钩子')
    targets=xml.findall('./Targets/Target')
    selected=os.getenv('CW32_TARGET')
    if selected:targets=[t for t in targets if t.findtext('TargetName')==selected]
    if len(targets)!=1:raise ValueError('请用 CW32_TARGET 选择目标')
    target=targets[0]
    opts=target.find('TargetOption/TargetCommonOption')
    device=opts.findtext('Device','')
    if device.upper() not in ('CW32F030C8','CW32F030C8T6'):raise ValueError('当前下载配置仅支持 CW32F030C8')
    files=[(project.parent/v.text).resolve() for v in target.findall('.//FilePath') if v.text]
    if base.is_file():base=Path(os.path.commonpath([project.parent,*[p.parent for p in files]]))
    if base.parent==base or not files or any(base not in p.parents for p in files):
        raise ValueError('请指定包含所有工程源文件的目录')
    def relative(p):
        return p.resolve().relative_to(base).as_posix()
    stem=opts.findtext('OutputName') or project.stem
    def artifact(tag,ext):
        return relative(project.parent/(opts.findtext(tag) or '.')/(stem+ext))
    return base,dict(project=relative(project),target=target.findtext('TargetName'),device=device,
        axf=artifact('OutputDirectory','.axf'),map=artifact('ListingPath','.map'),
        groups=[g.findtext('GroupName') for g in target.findall('./Groups/Group')],
        files=[relative(p) for p in files])

if __name__=='__main__':
    base,meta=discover(sys.argv[1])
    dest=Path(sys.argv[2]).resolve()
    if base==dest or base in dest.parents:raise ValueError('构建目录不能在工程内')
    shutil.copytree(base,dest,ignore=shutil.ignore_patterns('.git','.local','.idea','*.axf','*.map','*.o','*.obj','*.crf'))
    (dest/'workbench.json').write_text(json.dumps(meta,ensure_ascii=False),'utf8')
    print(meta['device'],meta['target'],len(meta['files']),'files')
