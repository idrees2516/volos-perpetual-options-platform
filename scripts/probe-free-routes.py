#!/usr/bin/env python3
"""Probe OmniRoute free routes for tagged-protocol tool compliance."""
import json, sys, time, urllib.request

KEY = ''
for line in open('/home/z/my-project/.env'):
    if line.startswith('OMNIROUTE_API_KEY='):
        KEY = line.strip().split('=', 1)[1]
URL = 'http://localhost:20128/v1/chat/completions'

OPEN_T = chr(60) * 2 + 'TOOL' + '_' + 'CALL' + chr(62) * 2
CLOSE_T = chr(60) * 2 + '/TOOL' + '_' + 'CALL' + chr(62) * 2

PROTOCOL = (
    'TOOL PROTOCOL (strict) - you have tools available.\n'
    'To call one, output one line in EXACTLY this format:\n'
    + OPEN_T + '{"name":"tool_name","arguments":{"param":"value"}}' + CLOSE_T + '\n'
    'Rules: valid JSON only; one call per line; nothing else on that line;\n'
    'stop immediately after the call and wait for the result;\n'
    'never invent tool results; if no tool is needed, answer normally without tags.'
)

def probe(model):
    body = {
        'model': model,
        'messages': [
            {'role': 'system', 'content': 'You are Quant, a strategy copilot. ' + PROTOCOL},
            {'role': 'user', 'content': 'Backtest opening range breakout on bitcoin 15m. Call quant_plan now with the brief.'},
        ],
        'tools': [{
            'type': 'function',
            'function': {
                'name': 'quant_plan',
                'description': 'Turn a natural-language brief into a concrete plan',
                'parameters': {'type': 'object', 'properties': {'brief': {'type': 'string'}}, 'required': ['brief']},
            },
        }],
        'max_tokens': 400,
    }
    req = urllib.request.Request(URL, data=json.dumps(body).encode(), headers={
        'Content-Type': 'application/json', 'Authorization': 'Bearer ' + KEY})
    t0 = time.time()
    try:
        with urllib.request.urlopen(req, timeout=120) as r:
            d = json.loads(r.read())
        content = d['choices'][0]['message'].get('content') or ''
        native = bool(d['choices'][0]['message'].get('tool_calls'))
        ok = OPEN_T in content and CLOSE_T in content and 'quant_plan' in content
        return 'TAG-OK' if ok else ('native' if native else 'NO-CALL'), '%.1fs | %r' % (time.time() - t0, content[:200])
    except Exception as e:
        return 'FAIL', '%s %.1fs' % (str(e)[:120], time.time() - t0)

for model in sys.argv[1:]:
    verdict, detail = probe(model)
    print('%-38s %-8s %s' % (model, verdict, detail), flush=True)
