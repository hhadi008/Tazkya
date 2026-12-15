import re, json, sys
src = sys.argv[1]; out = sys.argv[2]
AX = {'محور القلب':'qalb','محور النفس':'nafs','محور النشاط والفتور':'futur'}
TS = re.compile(r'\[(\d\d:\d\d)\]\((https://[^)]+)\)')
courses = []
for n in range(1,6):
    lines = open(f'{src}/cours-0{n}.md', encoding='utf-8').read().split('\n')
    title = lines[0].lstrip('# ').split('—',1)[1].strip()
    video = next(l for l in lines if l.startswith('- الفيديو:')).split(':',1)[1].strip().split(' ')[0]
    dur = re.search(r'\((.*?)\)', next(l for l in lines if l.startswith('- الفيديو:')))
    sec, sub = None, None; items = []; intro=None; k=0
    for l in lines[1:]:
        if l.startswith('## '):
            h = l[3:].strip(); sub=None
            if h.startswith('أفكار للتطبيق'): sec='skip'
            elif h.startswith('محور'):
                sec = next((v for kk,v in AX.items() if h.startswith(kk)), None)
            elif h.startswith('صور تعليمية'): sec='img'
            elif h.startswith('قواعد'): sec='rules'
            elif h.startswith('نصوص شرعية'): sec='texts'
            elif h.startswith('الفكرة الكبرى'): sec='idea'
            else: sec='skip'
            continue
        if l.startswith('### '):
            sub = l[4:].strip()
            if sub.startswith('صور تعليمية'): sub='img'
            continue
        if sec in (None,'skip'): continue
        m = re.match(r'^(\s*)(?:-|\d+\.)\s+(.*)$', l)
        if sec=='idea' and l.startswith('[تلخيص]'):
            intro = l.replace('[تلخيص]','').strip(); continue
        if not m: continue
        ind, body = m.group(1), m.group(2)
        times = [(t,u) for t,u in TS.findall(body)]
        text = re.sub(r'\s*—\s*(\[\d\d:\d\d\]\([^)]+\)\s*/?\s*)+$', '', body.strip())
        text = TS.sub(lambda m: m.group(1), text).strip()
        if '[نص⚠]' in text: label='نص'; warn=True
        elif '[تلخيص]' in text: label='تلخيص'; warn='⚠' in text
        elif text.startswith('⚠'): label='تلخيص'; warn=True
        else: label='تلخيص'; warn='⚠' in text
        text = text.replace('[نص⚠]','').replace('[تلخيص]','').strip()
        if text.startswith('⚠'): text=text[1:].strip()
        if ind and items:  # sub-note
            items[-1].setdefault('notes',[]).append(text.lstrip('⚠ ').strip()); continue
        if not times and not ind and sec!='texts':
            # paragraph-like line without time: keep as note-less item
            pass
        kind = 'img' if (sec=='img' or sub=='img') else 'cit'
        axis = sec if sec in ('qalb','nafs','futur') else None
        k+=1
        items.append({'id':f'c{n}-{k:02d}','kind':kind,'axis':axis,'sec':sec,'sub':sub if sub!='img' else None,
                      'label':label,'warn':warn,'text':text,
                      't':[t for t,u in times]})
    vid = re.search(r'youtu\.be/([\w-]+)', video).group(1)
    courses.append({'n':n,'title':title,'video':vid,'duration':dur.group(1) if dur else '',
                    'titleWarn': n>=3,'intro':intro,'items':items})
json.dump(courses, open(out,'w',encoding='utf-8'), ensure_ascii=False, indent=1)
for c in courses: print(c['n'], c['title'], c['video'], len(c['items']))
