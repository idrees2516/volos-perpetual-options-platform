#!/usr/bin/env python3
"""Matrix-probe prompt variants that make free routes emit the tagged call."""
import json, sys, time, urllib.request

KEY = ''
for line in open('/home/z/my-project/.env'):
    if line.startswith('OMNIROUTE_API_KEY='):
        KEY = line.strip().split('=', 1)[1]
URL = 'http://localhost:20128/v1/chat/completions'

OPEN_T = chr(60) * 2 + 'TOOL' + '_' + 'CALL' + chr(62) * 2
CLOSE_T = chr(60) * 2 + '/TOOL' + '_' + 'CALL' + chr(62) * 2

BASE = (
    'TOOL PROTOCOL (strict) - you have tools available.\n'
    'To call one, output one line in EXACTLY this format:\n'
    + OPEN_T + '{"name":"tool_name","arguments":{"param":"value"}}' + CLOSE_T + '\n'
    'Rules: valid JSON only; one call per line; nothing else on that line;\n'
    'stop immediately after the call and wait for the result;\n'
    'never invent tool results; if no tool is needed, answer normally without tags.'
)
EXAMPLE = (
    '\nEXAMPLE of a correct tool call (this exact format, nothing else on the line):\n'
    'user: "plan a mean reversion test on ETH 1h with 5000 capital"\n'
    'assistant: ' + OPEN_T + '{"name":"quant_plan","arguments":{"brief":"plan a mean reversion test on ETH 1h with 5000 capital"}}' + CLOSE_T + '\n'
    'The call line is the ONLY thing you output when a tool is needed. Do not narrate, do not ask for confirmation, do not mention MCP.'
)
SUFFIX = (
    '\n[Call quant_plan NOW with this brief as the arguments. Output ONLY the '
    + OPEN_T + '...' + CLOSE_T + ' line.]'
)

VARIANTS = {
    'v1-example': (BASE + EXAMPLE, None),
    'v2-example-suffix': (BASE + EXAMPLE, SUFFIX),
    'v3-suffix-only': (BASE, SUFFIX),
}

def probe(model, sys_prompt, user_suffix):
    user = 'Backtest opening range breakout on bitcoin 15m, profit factor at least 1.2. Call quant_plan now.'
    if user_suffix:
        user = user + user_suffix
    body = {
        'model': model,
        'messages': [
            {'role': 'system', 'content': 'You are Quant, a strategy copilot. ' + sys_prompt},
            {'role': 'user', 'content': user},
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
        ok = OPEN_T in content and CLOSE_T in content and 'quant_plan' in content
        return 'TAG-OK' if ok else 'NO', '%.1fs | %r' % (time.time() - t0, content[:220])
    except Exception as e:
        return 'FAIL', '%s %.1fs' % (str(e)[:120], time.time() - t0)

models = sys.argv[1:] or ['cfp/zai-org/glm-5.2', 'cfp/moonshotai/kimi-k2.7-code']
for model in models:
    for name, (sys_p, suffix) in VARIANTS.items():
        verdict, detail = probe(model, sys_p, suffix)
        print('%-32s %-18s %-7s %s' % (model, name, verdict, detail), flush=True)
