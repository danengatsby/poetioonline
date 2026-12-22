"""Build the read-only POETIO thesaurus. Python 3 standard library only.
Run in a work directory using the two source files below. The destination
must be new. Validate the output before installing it alongside server.js.
"""
import collections, gzip, hashlib, json, re, sqlite3, sys, unicodedata
from pathlib import Path
from xml.etree import ElementTree as ET

# Romanian Wordnet 3.0, Romanian Academy / RACAI, Dan Tufiș and Verginica
# Barbu Mititelu, https://www.racai.ro/p/llod/index_en.html (CC BY-SA 4.0).
# Open English Wordnet 2024, Open English Wordnet Community, derived from
# Princeton WordNet, https://en-word.net/ (CC BY 4.0).
# Normalised and regrouped for lookup. Adapted lexical data CC BY-SA 4.0.
# https://creativecommons.org/licenses/by-sa/4.0/
sources = {
    'rown.json':('https://www.racai.ro/p/llod/resources/rown-3.0.json','8cdaac317ba5b96a175a631ed1ca4e2dfde19388bd22d776b16991d868eca374'),
    'oewn.xml.gz':('https://en-word.net/static/english-wordnet-2024.xml.gz','e1f633b0a93758cae34ea27c44c4dad310a8af2467b155f99dd6673af697e875')
}
extras = """
ro|a|aspect plăcut|frumos,atrăgător,încântător,chipeș|urât,respingător
ro|a|armonie a formelor|frumoasă,atrăgătoare,încântătoare|urâtă,respingătoare
ro|n|sentiment de afecțiune|iubire,dragoste,amor|ură,aversiune
ro|n|stare de mulțumire sufletească|fericire,bucurie,beatitudine|nefericire,tristețe
ro|a|stare sufletească|fericit,bucuros,încântat|nefericit,trist
ro|a|stare sufletească|fericită,bucuroasă,încântată|nefericită,tristă
ro|n|lipsa zgomotului|liniște,tăcere,acalmie|zgomot,gălăgie
ro|n|lipsa conflictului|pace|război
ro|n|prezența luminii|lumină,strălucire|întuneric,beznă
ro|n|starea unei ființe|viață,existență|moarte
ro|n|ceea ce corespunde realității|adevăr|minciună,neadevăr
ro|n|așteptare încrezătoare|speranță,nădejde|deznădejde,disperare
ro|n|capacitatea de a înfrunta un pericol|curaj,bravură,îndrăzneală|lașitate
ro|a|dimensiune|mare,imens,uriaș|mic,mărunt
ro|a|caracter|bun,blând,binevoitor|rău
ro|a|temperatură|cald|rece
ro|a|viteză|rapid,iute,grabnic|lent,încet
ro|a|vechime|vechi|nou,recent
ro|a|stare|viu,în viață|mort,decedat
ro|n|dorința de a revedea pe cineva|dor,alean,dorință,nostalgie|
ro|n|compoziție în versuri|poezie,poem|
ro|n|rând dintr-o poezie|vers,stih|
ro|v|sentiment pentru cineva|iubi,îndrăgi,adora|urî,detesta
ro|n|stare de neliniște|frică,teamă,spaimă|
ro|n|lumină la orizont|zori,auroră|amurg,înserare
ro|n|sfârșitul zilei|seară|dimineață
ro|n|lipsa de constrângeri|libertate,independență|captivitate
ro|n|stare de calm|seninătate,liniște,calm|neliniște,agitație
ro|n|relație între oameni|prietenie,amiciție|dușmănie
ro|a|luminozitate|luminos,strălucitor|întunecat
ro|a|stare a vremii|senin,limpede|înnorat
ro|a|stare afectivă|vesel,voios,bucuros|trist,mâhnit
ro|n|însușire estetică|frumusețe,splendoare|urâțenie
ro|a|înălțime|înalt|scund
ro|n|autor de poezii|poet,versificator|
ro|n|momentul zilei|zi|noapte
ro|n|putere de a crea|imaginație,fantezie|
ro|n|corespondență de sunete|rimă,rimare|
ro|n|stare de apăsare|melancolie,tristețe,mâhnire|veselie
en|a|pleasing to the eye|beautiful,lovely,gorgeous,attractive|ugly,unattractive
en|a|feeling joy|happy,joyful,cheerful,glad|sad,unhappy
en|a|emotional state|sad,sorrowful,unhappy|happy,cheerful
en|n|deep affection|love,affection,adoration|hate,hatred
en|v|feel deep affection|love,adore,cherish|hate,loathe
en|n|illumination|light,brightness|darkness,gloom
en|n|freedom from noise|silence,quiet,stillness|noise
en|n|emotional state|happiness,joy,delight|sadness,unhappiness
en|n|a state without war|peace|war
en|n|a living state|life,existence|death
en|n|a hopeful outlook|hope,optimism|despair,hopelessness
en|n|a wish for someone absent|longing,yearning,pining|
en|n|poetic composition|poem,verse|
en|n|writing in verse|poetry,verse|
en|n|time of day|day,daytime|night,nighttime
en|a|size|big,large,great|small,little
en|a|of high quality|good,fine,excellent|bad,poor
en|a|temperature|hot|cold
en|a|brightness|bright,luminous,radiant|dark,dim
en|a|speed|fast,quick,rapid|slow
en|a|weight of a load|heavy|light
en|n|truthfulness|truth|falsehood,lie
en|n|inner strength|courage,bravery|cowardice
en|n|tranquillity|calm,peace,serenity|turmoil
en|n|a feeling of sorrow|grief,sorrow,sadness|joy
en|a|lack of fear|brave,courageous,bold|cowardly
en|a|age|old,elderly|young
en|a|age of an object|old|new
en|a|degree of difficulty|easy,simple|difficult,hard
en|n|a match of sounds|rhyme,rime|
"""

def clean(s):
    return unicodedata.normalize("NFC",s).translate(str.maketrans("şţŞŢ_’","șțȘȚ '")).strip().replace('[se] ','se ')

def key(s):
    return ''.join(c for c in unicodedata.normalize('NFD',s.lower()) if unicodedata.category(c)!='Mn')

def romanian():
    data=json.loads(Path('rown.json').read_text(encoding='utf-8-sig'))['@graph'][0]
    words=collections.defaultdict(list)
    for entry in data['entry']:
        for sense in entry['sense']:
            words[sense['synsetRef']].append(clean(entry['lemma']['writtenForm']))
    for syn in data['synset']:
        group=words[syn['@id']]
        opposite=[w for r in syn.get('relations',[]) if r['relType']=='antonym' for w in words[r['target']]]
        desc=syn['definition'][0].get('gloss','') if syn['definition'] else ''
        for w in group:
            yield 'ro',w,syn['partOfSpeech'],desc,group,opposite,1

def english():
    senses,forms,ranks={},{},{}
    targets=collections.defaultdict(list)
    for _,entry in ET.iterparse(gzip.open('oewn.xml.gz')):
        if entry.tag=='LexicalEntry':
            word=clean(entry.find('Lemma').get('writtenForm'))
            forms[entry.get('id')]=word
            for i,sense in enumerate(entry.findall('Sense')):
                senses[sense.get('id')]=word
                sk=(sense.get('synset'),word)
                ranks[sk]=i+1
                targets[sk].extend(r.get('target') for r in sense.findall('SenseRelation') if r.get('relType')=='antonym')
            entry.clear()
        elif entry.tag=='Synset':
            group=[forms[m] for m in entry.get('members').split()]
            for w in group:
                sk=(entry.get('id'),w)
                yield 'en',w,entry.get('partOfSpeech'),entry.findtext('Definition'),group,[senses[i] for i in targets.get(sk,[])],ranks.get(sk,99)
            entry.clear()

def editorial():
    for line in extras.strip().splitlines():
        lang,pos,desc,left,right=line.split('|')
        first,second=left.split(','),right.split(',') if right else []
        for words,opposites in ((first,second),(second,first)):
            for w in words:
                yield lang,w,pos,desc,words,opposites,0

def valid(w):
    return 0<len(w)<=70 and w[0].isalpha() and all(c.isalpha() or c in " -'" for c in w)

def rows():
    for generate in (editorial,romanian,english):
        for lang,w,pos,desc,group,opposite,priority in generate():
            if not valid(w):continue
            if pos=='s':pos='a'
            desc=' '.join((desc or '').split()).split(';')[0]
            if len(desc)>145:desc=desc[:142].rsplit(' ',1)[0]+'…'
            related=lambda items:list(dict.fromkeys(x for x in items if valid(x) and x.lower()!=w.lower()))
            syn=related(group)
            ant=[x for x in related(opposite) if x not in syn]
            if not syn and not ant:continue
            yield (lang,key(w),w,pos,desc,','.join(syn),','.join(ant),priority)

if __name__=='__main__':
    outfile=Path(sys.argv[1] if len(sys.argv)>1 else 'lexicon.sqlite')
    if outfile.exists():raise SystemExit('Choose a new output file')
    for f,(url,h) in sources.items():
        if not Path(f).is_file() or hashlib.sha256(Path(f).read_bytes()).hexdigest()!=h:
            raise SystemExit('Expected '+f+' from '+url)
    db=sqlite3.connect(outfile)
    with db:
        db.execute('CREATE TABLE lex(lang TEXT,k TEXT,word TEXT,pos TEXT,meaning TEXT,syn TEXT,ant TEXT,priority INTEGER)')
        db.executemany('INSERT INTO lex VALUES (?,?,?,?,?,?,?,?)',rows())
        db.execute('CREATE INDEX lookup ON lex(lang,k)')
        db.execute('CREATE TABLE sources(url TEXT,sha256 TEXT)')
        db.executemany('INSERT INTO sources VALUES (?,?)',sources.values())
        for row in db.execute("SELECT lang,count(DISTINCT k),count(DISTINCT CASE WHEN syn!='' THEN k END),count(DISTINCT CASE WHEN ant!='' THEN k END) FROM lex GROUP BY lang"):print(row)
        assert db.execute('PRAGMA integrity_check').fetchone()==('ok',)
    db.close()
