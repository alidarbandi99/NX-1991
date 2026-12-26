"""Optional conversation inference. No provider receives the raw greenhouse report."""
import json
import os
import sys
from time import monotonic
from threading import Lock
from http.client import HTTPException as TransportError
from urllib.request import Request, build_opener, ProxyHandler

from .cloud import NoRedirect, PROVIDERS

CHAT_PROVIDERS = PROVIDERS
_local_cache = (0, None)
_discovery = Lock()


def local_model():
    """Prefer the configured chat model. Never pull weights or contact a remote host."""
    global _local_cache
    model = os.environ.get("AGRINEST_LOCAL_CHAT_MODEL")
    if model:
        return model
    with _discovery:
        expires, model = _local_cache
        if monotonic() < expires:
            return model
        model = None
        try:
            opener = build_opener(NoRedirect(), ProxyHandler({}))
            with opener.open("http://127.0.0.1:11434/api/tags", timeout=0.5) as response:
                items = json.loads(response.read(131072))["models"]
            for item in items:
                name = item.get("model", "")
                if not isinstance(name, str) or any(t in name.lower() for t in ("embed","coder","vision","cloud","rerank")):
                    continue
                if name.split(":")[0] in ("qwen3","qwen2.5","gemma3","llama3.2","llama3.1","mistral","gpt-oss"):
                    model = name
                    break
        except (OSError,TransportError,ValueError,TypeError,KeyError,AttributeError,RecursionError):
            pass
        _local_cache = monotonic()+30, model
        return model


def available():
    if sys.platform == 'emscripten':
        return []
    names = [name for name, (_, _, key) in CHAT_PROVIDERS.items() if os.environ.get(key)]
    if local_model():
        names.insert(0, 'local')
    return names

def complete(provider, instructions, data):
    if not provider or provider not in available():
        return None
    headers = {'Content-Type': 'application/json'}
    handlers = [NoRedirect()]
    if provider == 'local':
        model = local_model()
        endpoint = 'http://127.0.0.1:11434/v1/chat/completions'
        handlers.append(ProxyHandler({}))
    else:
        endpoint, model, key = CHAT_PROVIDERS[provider]
        headers['Authorization'] = 'Bearer ' + os.environ[key]
    body = dict(model=model, temperature=0.15, stream=False,
                messages=[dict(role='system', content=instructions),
                          dict(role='user', content=json.dumps(data, ensure_ascii=False))],
                response_format={'type':'json_object'})
    if provider=='local':
        body['max_tokens'] = 1050 if 'evidence' in data else 450
    else:
        body['max_completion_tokens'] = 3000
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
        if result.get('model') not in (model,model.removesuffix(':free')):
            return None
        choice = result['choices'][0]
        if choice['finish_reason'] != 'stop' or choice['message'].get('tool_calls'):
            return None
        value = json.loads(choice['message']['content'])
        return value if isinstance(value,dict) else None
    except (OSError,TransportError,ValueError,TypeError,KeyError,IndexError,RecursionError):
        return None
