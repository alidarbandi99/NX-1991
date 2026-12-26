"""Optional conversation inference. No provider receives the raw greenhouse report."""
import json
import os
import sys
from http.client import HTTPException as TransportError
from urllib.request import Request, build_opener, ProxyHandler

from .cloud import NoRedirect, PROVIDERS

CHAT_PROVIDERS = {**PROVIDERS, "github": (
    "https://models.github.ai/inference/chat/completions",
    "openai/gpt-4.1-mini", "AGRINEST_GITHUB_MODELS_TOKEN")}


def available():
    if sys.platform == 'emscripten':
        return []
    names = [name for name, (_, _, key) in CHAT_PROVIDERS.items() if os.environ.get(key)]
    if os.environ.get('AGRINEST_LOCAL_CHAT_MODEL'):
        names.insert(0, 'local')
    return names

def complete(provider, instructions, data):
    if provider not in available():
        return None
    headers = {'Content-Type': 'application/json'}
    handlers = [NoRedirect()]
    if provider == 'local':
        model = os.environ['AGRINEST_LOCAL_CHAT_MODEL']
        endpoint = 'http://127.0.0.1:11434/v1/chat/completions'
        handlers.append(ProxyHandler({}))
    else:
        endpoint, model, key = CHAT_PROVIDERS[provider]
        headers['Authorization'] = 'Bearer ' + os.environ[key]
    body = dict(model=model, temperature=0.15, stream=False,
                messages=[dict(role='system', content=instructions),
                          dict(role='user', content=json.dumps(data, ensure_ascii=False))],
                response_format={'type':'json_object'})
    body['max_tokens' if provider in ('local','github') else 'max_completion_tokens'] = 3000
    if provider == 'nemotron':
        body['provider'] = {'allow_fallbacks': False, 'data_collection': 'deny'}
    if provider == 'gpt_oss':
        body['reasoning_effort'] = 'low'
    try:
        req = Request(endpoint, data=json.dumps(body).encode(), headers=headers)
        with build_opener(*handlers).open(req, timeout=150 if provider == 'local' else 40) as response:
            raw = response.read(262145)
        if len(raw) > 262144:
            return None
        result = json.loads(raw)
        if not isinstance(result,dict):
            return None
        if provider == 'github':
            if not str(result.get('model','')).removeprefix('openai/').startswith('gpt-4.1-mini'):
                return None
        elif result.get('model') not in (model,model.removesuffix(':free')):
            return None
        choice = result['choices'][0]
        if choice['finish_reason'] != 'stop' or choice['message'].get('tool_calls'):
            return None
        value = json.loads(choice['message']['content'])
        return value if isinstance(value,dict) else None
    except (OSError,TransportError,ValueError,TypeError,KeyError,IndexError,RecursionError):
        return None
