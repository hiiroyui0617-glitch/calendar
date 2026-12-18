"""Start the local desktop preview. The server distribution is supplied separately."""
import sys
import threading
import time
import webbrowser
from pathlib import Path

BASE = Path(__file__).resolve().parent
SERVER = BASE / 'server_private'
URL = 'http://127.0.0.1:8000'


def ready_browser(server):
    for _ in range(150):
        if server.started:
            webbrowser.open(URL)
            return
        time.sleep(0.1)


def main():
    if not (SERVER / 'main.py').is_file():
        sys.exit('server_private フォルダーを start.py の隣に配置してください。')
    if not (BASE / 'static' / 'index.html').is_file():
        sys.exit('画面ファイルがありません。リポジトリ全体を展開してください。')
    import os
    if os.environ.get('CAL_ORIGIN', URL).rstrip('/') != URL:
        sys.exit('この起動方法はローカル確認専用です。')
    try:
        import uvicorn
    except ImportError:
        sys.exit('先に server_private/requirements.txt をインストールしてください。')
    sys.path.insert(0,str(SERVER))
    config = uvicorn.Config('main:app',host='127.0.0.1',port=8000,
                            access_log=False,proxy_headers=False,server_header=False)
    server = uvicorn.Server(config)
    if '--no-browser' not in sys.argv:
        threading.Thread(target=ready_browser,args=(server,),daemon=True).start()
    print('Yoteliq  ' + URL + '    Ctrl+C で停止')
    try:
        server.run()
    except SystemExit as exc:
        if exc.code:
            print('起動できません。ポート8000の使用状況と上記のエラーを確認してください。')
        raise
    if not server.started:
        sys.exit('サーバーが起動しませんでした。フォルダーの配置と設定を確認してください。')


if __name__=='__main__':
    main()
