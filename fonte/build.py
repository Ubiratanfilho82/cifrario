import json,re
core=open('core.js').read(); sample=open('sample.txt').read()
t=open('index.template.html').read()
t=t.replace('/*CORE*/',core).replace('/*SAMPLE*/',json.dumps(sample,ensure_ascii=False))
open('dist/index.html','w').write(t)
