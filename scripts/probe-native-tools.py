#!/usr/bin/env python3
"""Probe OmniRoute free pools for NATIVE OpenAI tool_calls (no protocol)."""
import json, sys, time, urllib.request

KEY = ''
for line in open('/home/z/my-project/.env'):
    if line.startswith('OMNIROUTE_API_KEY='):
        KEY = line.strip().split('=', 1)[1]
URL = 'http://localhost:20128/v1/chat/completions'

def probe(model):
    body = {
        'model': model,
        'messages': [
            {'role': 'system', 'content': 'You are Quant, a strategy copilot. Use tools when asked.'},
            {'role': 'user', 'content': 'Call quant_plan with brief "backtest ORB on bitcoin 15m, PF at least 1.2".'},
        ],
        'tools': [{
            'type': 'function',
            'function': {
                'name': 'quant_plan',
                'description': 'Turn a natural-language brief into a concrete plan',
                'parameters': {'type': 'object', 'properties': {'brief': {'type': 'string'}}, 'required': ['brief']},
            },
        }],
        'tool_choice': 'auto',
        'max_tokens': 400,
    }
    req = urllib.request.Request(URL, data=json.dumps(body).encode(), headers={
        'Content-Type': 'application/json', 'Authorization': 'Bearer ' + KEY})
    t0 = time.time()
    try:
        with urllib.request.urlopen(req, timeout=120) as r:
            d = json.loads(r.read())
        msg = d['choices'][0]['message']
        tc = msg.get('tool_calls')
        if tc:
            return 'NATIVE', '%.1fs | %s' % (time.time() - t0, json.dumps(tc)[:180])
        return 'NO', '%.1fs | %r' % (time.time() - t0, (msg.get('content') or '')[:120])
    except Exception as e:
        return 'FAIL', '%s %.1fs' % (str(e)[:130], time.time() - t0)

for model in sys.argv[1:]:
    verdict, detail = probe(model)
    print('%-40s %-7s %s' % (model, verdict, detail), flush=True)
