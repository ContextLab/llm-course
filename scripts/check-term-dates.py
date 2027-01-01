#!/usr/bin/env python3
"""Check that every date in the course agrees with the term schedule.

Run from anywhere: python3 scripts/check-term-dates.py
Compares notes/winter-2027/schedule.md with the syllabus, outline, assignment pages
and notebooks, Canvas text, and day/date statements in the slides. Prints each
mismatch as FAIL and exits 1 if there are any.

For a new term, update the year (2027), the first Monday (January 4), the schedule
path, and the list of slide statements (`claims`) near the end.
"""
import re,glob,datetime as D,subprocess
import os,sys
R=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))+'/'
MON=dict(jan=1,feb=2,mar=3); WD=['mon','tue','wed','thu','fri','sat','sun']; bad=0
def fail(*a):
    global bad; bad+=1; print('FAIL',*a)
src=[R+x for x in ['admin/syllabus.md','admin/canvas-content.md','admin/github-tutorial.md','slides/README.md','index.html','syllabus/index.html','assignments/README.md','assignments/index.html','scripts/build-pages.py','demos/README.md','notes/winter-2027/schedule.md']]
for g in ['assignments/*/README.md','assignments/*/*.ipynb','assignments/*/index.html','slides/week*/*.md','slides/week*/*.ipynb']: src+=glob.glob(R+g)
n=0
for f in src:
    for i,l in enumerate(open(f),1):
        for m in re.finditer(r'\b(Mon|Tue|Tues|Wed|Thu|Thur|Fri|Sat|Sun)[a-z]*,? (Jan|Feb|Mar)[a-z]* (\d+)\b',l):
            n+=1; d=D.date(2027,MON[m[2].lower()],int(m[3]))
            if WD[d.weekday()]!=m[1][:3].lower(): fail(f,i,m[0])
print('files',len(src),'weekday/date pairs checked:',n)
sch=open(R+'notes/winter-2027/schedule.md').read(); lec={}
for row in re.finditer(r'^\| (\d+) \| .*? \| (.*) \|$',sch,re.M):
    wk=int(row[1])
    for m in re.finditer(r'L(\d+) (Mon|Wed|Thu|Fri)(?: (Jan|Feb|Mar) (\d+))?',row[2]):
        d=D.date(2027,MON[m[3].lower()],int(m[4])) if m[3] else None
        lec[int(m[1])]=(wk,d or D.date(2027,1,4)+D.timedelta(7*(wk-1)))
    for m in re.finditer(r'L(\d+): |L27 Mon',row[2]): pass
assert len(lec)==27,sorted(lec)
due={};rel={}
for m in re.finditer(r'^\| (\d|Final)[^|]*\| \w+ (\w+) (\d+) \(L(\d+)\) \| \w+ (\w+) (\d+) \|',sch,re.M): rel[m[1]]=((m[2],int(m[3])),int(m[4])); due[m[1]]=(m[5],int(m[6]))
print(rel,due); assert len(due)==6
s=open(R+'admin/syllabus.md').read(); det=s[s.index('## Detailed'):]; wk=0; seen=[]
for l in det.split('\n'):
    if m:=re.match(r'### Week (\d+)',l): wk=int(m[1])
    if m:=re.match(r'\| (\w{3}) (\w{3}) (\d+)[^|]*\| Lecture (\d+) \|',l):
        k=int(m[4]); seen.append(k); d=lec[k][1]
        if (wk,d)!=(lec[k][0],D.date(2027,MON[m[2].lower()],int(m[3]))): fail('syll',l[:60])
        if '/lecture' in l and f'lecture{k}.html' not in l: fail('syll link',k)
        for a in due:
            nm='Final Project' if a=='Final' else f'Assignment {a}'
            if (re.search(rf'\[{nm}\]\([^)]*\) Rel',l) is not None)!=(rel[a][1]==k): fail('syll rel',k,a)
            q=re.search(rf'\[{nm}\]\([^)]*\) Due \([^)]*?(\w{{3}}) (\d+),',l)
            if q and (q[1],int(q[2]))!=due[a]: fail('syll due',a)
            if (q is not None)!=(D.date(2027,MON[due[a][0].lower()],due[a][1])==d): fail('due not on lecture day',a,k)
assert seen==list(range(1,28)),seen
# summary table
tab=s[s.index('## Course Schedule'):s.index('## Detailed')]
got={}
for m in re.finditer(r'^\| (\d+) \| .*\|(.*) \|$',tab,re.M):
    for q in re.finditer(r'\[(?:Assignment )?(\d|Final)[^\]]*\]\([^)]*\) (released|due) \((\w+) (\d+)',m[2]): got[q[1],q[2]]=((q[3],int(q[4])),int(m[1]))
for a in due:
    if got.get((a,'released'))!=(rel[a][0],lec[rel[a][1]][0]): fail('table rel',a)
    g=got.get((a,'due'))
    if not g or g[0]!=due[a] or (D.date(2027,MON[due[a][0].lower()],due[a][1])-D.date(2027,1,4)).days//7+1!=g[1]: fail('table due',a,g)
o=open(R+'slides/README.md').read(); wk=0; seen=[]; cnt=0
for l in o[:o.index('## Accessing')].split('\n'):
    if m:=re.match(r'## Week (\d+)',l): wk=int(m[1])
    if m:=re.match(r'\*\*(\w+)[^(]*\(Lecture (\d+)\):\*\*',l):
        k=int(m[2]); seen.append(k)
        if (wk,m[1])!=(lec[k][0],lec[k][1].strftime('%A')): fail('outline',l)
    if m:=re.match(r'- \*\*(?:Assignment )?(\d|Final)[^*]*Released.*Due: (\w+) (\d+),',l):
        cnt+=1
        if (m[2],int(m[3]))!=due[m[1]] or rel[m[1]][1]!=seen[-1]: fail('outline rel',l)
    if m:=re.match(r'- \*\*📝 (?:Assignment )?(\d|Final).*?Due.*?\((\w+) (\d+),',l):
        cnt+=1
        if (m[2],int(m[3]))!=due[m[1]] or lec[seen[-1]][1]!=D.date(2027,MON[m[2].lower()],int(m[3])): fail('outline due',l)
    if (m:=re.search(r'slides/week\d+/lecture(\d+)\.',l)) and int(m[1])!=seen[-1]: fail('outline link',l)
assert seen==list(range(1,28)) and cnt==12,cnt
DN={'1':'eliza','2':'spam-classifier','3':'embeddings','4':'customer-service-bot','5':'gpt','Final':'final-project'}
full=dict(Jan='January',Feb='February',Mar='March')
for a,dn in DN.items():
    want=f'{full[due[a][0]]} {due[a][1]}, 2027'
    out='final-project' if a=='Final' else f'assignment-{a}'
    for f in glob.glob(R+f'assignments/{dn}-llm-course/README.md')+glob.glob(R+f'assignments/{dn}-llm-course/*.ipynb')+[R+f'assignments/{out}/index.html']:
        t=open(f).read(); g=re.findall(r'(?:January|February|March) \d+, 20\d\d',t)
        if set(g)!={want}: fail(f,g)
        if f.endswith('.ipynb'): __import__('json').loads(t)
    cv=open(R+'admin/canvas-content.md').read(); sec=cv[cv.index('### Final Project:' if a=='Final' else f'### Assignment {a}:'):]
    if f'**Due: {full[due[a][0]]} {due[a][1]}, 11:59' not in sec[:200]: fail('canvas',a)
    for f in ['assignments/README.md']:
        row=re.search(rf'^\| {a} \|.*$',open(R+f).read(),re.M)[0]
        if f'({rel[a][0][0]} {rel[a][0][1]})' not in row or f'**{due[a][0]} {due[a][1]},' not in row or f'Week {lec[rel[a][1]][0]} ' not in row: fail(f,row)
# slide day statements vs schedule: (lecture, regex for text, date)
def dl(a): return D.date(2027,MON[due[a][0].lower()],due[a][1])
claims=[(1,'Lecture 2 (Friday)',lec[2][1],4),(1,'Lecture 3 (Monday)',lec[3][1],0),(2,'Lecture 3 (Monday)',lec[3][1],0),(3,'Monday, January 25',dl('1'),0),(3,'on [Thursday]',lec[5][1],3),(4,'Tomorrow (Thursday X-hour)',lec[5][1],3),(4,'Starting Friday',lec[6][1],4),(5,'Lecture 6 (tomorrow)',lec[6][1],4),(6,'Monday, January 25',dl('1'),0),(6,'- **Wednesday**: tokenization',lec[7][1],2),(6,'- **Friday**: text classification',lec[8][1],4),(7,'Monday, January 25',dl('1'),0),(7,'Next lecture (Friday)',lec[8][1],4),(8,'Monday, January 25',dl('1'),0),(8,'Monday: POS Tagging',lec[9][1],0),(9,'Assignment 1 (due tonight!)',lec[9][1],0),(9,'due February 1',dl('2'),0),(9,'- **Wednesday:** classic embeddings',lec[10][1],2),(10,'On **Friday**',lec[11][1],4),(10,'Monday, February 1',dl('2'),0),(11,'Due: February 10',dl('3'),2),(12,'Up next (Wednesday)',lec[13][1],2),(16,'today, Wednesday, February 10',lec[16][1],2),(14,'Monday, February 15',dl('4'),0),(14,'Friday, February 12',lec[17][1],4),(15,'Monday, February 22',dl('5'),0),(17,'Monday, February 15',dl('4'),0),(18,'Monday, March 8',dl('Final'),0),(18,'today at 11:59',dl('4'),0),(18,'Monday, February 22',dl('5'),0),(20,'due on Monday',dl('5'),0),(21,'today at 11:59',lec[21][1],0),(21,'Monday, March 8',dl('Final'),0),(23,'Monday, March 8',dl('Final'),0),(24,'**March 8** (next Monday',dl('Final'),0),(27,'March 8',lec[27][1],0)]
for k,t,d,w in claims:
    f=glob.glob(R+f'slides/week*/lecture{k}.md')[0]
    if t not in open(f).read(): fail('claim text',k,t)
    if d.weekday()!=w: fail('claim day',k,t,d)
    q=re.search(r'(January|February|March) (\d+)',t)
    if q and D.date(2027,MON[q[1][:3].lower()],int(q[2]))!=d: fail('claim date',k,t,d)
assert lec[16][1]==dl('3') and lec[18][1]==dl('4') and lec[21][1]==dl('5') and lec[24][1]-lec[21][1]==D.timedelta(7) and lec[5][1]-lec[4][1]==D.timedelta(1)==lec[6][1]-lec[5][1] and lec[9][1]==dl('1')
print('slide claims',len(claims),'FAILURES',bad)
sys.exit(1 if bad else 0)
