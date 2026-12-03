"""Record a live local walkthrough and verify the UI with Playwright. No external hosts."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
import json
import math
import os
import struct
import subprocess
import tempfile
import time
import wave
import imageio_ffmpeg
from playwright.sync_api import sync_playwright

root = Path(__file__).parent
(root / ".entry").mkdir(exist_ok=True)
(root / "media").mkdir(exist_ok=True)
class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass

def write_tone(path):
    with wave.open(str(path), "wb") as wav:
        wav.setparams((1, 2, 12000, 0, "NONE", "not compressed"))
        data = [int(0.2 * 32767 * math.sin(2*math.pi*220*i/12000)) for i in range(24000)]
        wav.writeframes(struct.pack("<"+"h"*len(data), *data))

def caption(page, note):
    page.evaluate("""text => {
      let box=document.querySelector('#video-caption');
      if(!box){box=document.createElement('aside');box.id='video-caption';document.body.append(box);}
      box.style='position:fixed;bottom:0;left:0;right:0;z-index:5;padding:14px 40px;background:#efe8cb;color:#22291f;font:18px/1.3 Segoe UI,sans-serif;text-align:center;border-top:2px solid #526c44';
      box.textContent=text;
    }""", note)
server=ThreadingHTTPServer(('127.0.0.1',0), partial(Quiet,directory=str(root)))
job=Thread(target=server.serve_forever,daemon=True)
job.start()
try:
    with tempfile.TemporaryDirectory(dir=root/'.entry') as tmp, sync_playwright() as pw:
        tmp=Path(tmp)
        browser=pw.chromium.launch(executable_path=os.environ.get("LISTEN_FOLD_BROWSER") or None)
        options=dict(viewport={'width':1280,'height':960},accept_downloads=True,record_video_dir=str(tmp),record_video_size={'width':1280,'height':960})
        ctx=browser.new_context(**options)
        p=ctx.new_page()
        start_time=time.monotonic()
        offsite=[]
        p.on('request',lambda req: offsite.append(req.url) if req.url.startswith(('http://','https://')) and '127.0.0.1' not in req.url else None)
        p.goto('http://127.0.0.1:'+str(server.server_port))
        p.locator('.group').first.wait_for()
        assert p.locator('.group').count()==3
        # Prove the full timeline occupies one Tab stop and that keyboard navigation reaches its last window.
        window=p.locator('#timeline button').first
        window.focus()
        p.keyboard.press('End')
        assert p.locator('#timeline button').last.evaluate("node=>node===document.activeElement")
        p.keyboard.press('Home')
        assert window.evaluate("node=>node===document.activeElement")
        p.locator('header').scroll_into_view_if_needed()
        p.screenshot(path=str(root/'media'/'overview.png'))
        caption(p,'Listen Fold chooses a small set of excerpts to audition from a single recording.')
        p.wait_for_timeout(4600)
        caption(p,'This original 30-second example mixes a low drone, a ringing pulse and textured noise.')
        p.wait_for_timeout(4600)
        p.locator('.group .excerpt').nth(1).click()
        audio_start=time.monotonic()-start_time
        assert 'Playing' in p.locator('#notice').inner_text()
        caption(p,'A group covers matching windows wherever they occur. Play excerpt auditions its real representative.')
        p.wait_for_timeout(5200)
        p.locator('#count').select_option('2')
        assert p.locator('.group').count()==2
        caption(p,'With a budget of two, k-medoids refits the groups. Six seconds cover both representatives.')
        p.wait_for_timeout(5200)
        with p.expect_download() as event:
            p.locator('#export').click()
        target=tmp/'cues.json'
        event.value.save_as(str(target))
        cues=json.loads(target.read_text(encoding='utf-8'))
        assert len(cues['windows'])==10 and len(cues['representatives'])==2
        p.locator('summary').click()
        p.locator('details').scroll_into_view_if_needed()
        caption(p,'The local JSON contains cue times, memberships and five acoustic features per window.')
        p.wait_for_timeout(4900)
        fixture=tmp/'reference-tone.wav'
        write_tone(fixture)
        p.locator('#file').set_input_files(str(fixture))
        p.get_by_text('reference-tone.wav',exact=True).wait_for()
        assert p.locator('.group').count()==1
        p.locator('#file').set_input_files({'name':'broken.wav','mimeType':'audio/wav','buffer':b'no audio here'})
        p.locator('#notice').get_by_text('Your current recording is still available.',exact=False).wait_for()
        assert p.locator('#source').inner_text()=='reference-tone.wav'
        p.locator('#file').set_input_files({'name':'empty.wav','mimeType':'audio/wav','buffer':b''})
        p.locator('#notice').get_by_text('This file is empty.',exact=False).wait_for()
        assert p.locator('#source').inner_text()=='reference-tone.wav'
        p.locator('#clear').click()
        assert p.locator('#empty').is_visible() and p.locator('#analysis').is_hidden()
        assert p.locator('#file').evaluate("node=>node===document.activeElement")
        p.locator('#file').set_input_files(str(fixture))
        p.get_by_text('reference-tone.wav',exact=True).wait_for()
        p.locator('header').scroll_into_view_if_needed()
        caption(p,'A real file imported through the browser now yields one representative and a two-second final window.')
        p.wait_for_timeout(5100)
        p.locator('#example').click()
        p.locator('#count').select_option('3')
        caption(p,'Nothing leaves the browser. Hosted files are static and there is no API key, model service or upload endpoint.')
        p.wait_for_timeout(4500)
        p.locator('#video-caption').evaluate('el=>el.remove()')
        p.set_viewport_size({'width':320,'height':720})
        assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
        assert not offsite,offsite
        p.screenshot(path=str(root/'media'/'mobile.png'),full_page=True)
        video=p.video
        ctx.close()
        ff=imageio_ffmpeg.get_ffmpeg_exe()
        output=root/'media'/'walkthrough.mp4'
        segment=tmp/'played.raw'
        script="""import {example,analyze,sampleRate} from './model.js';import {writeFileSync} from 'node:fs';
        const s=example(),r=analyze(s),row=r.rows[r.groups[1].center];
        const excerpt=s.slice(row.start*sampleRate,row.end*sampleRate);
        writeFileSync(process.argv[1],Buffer.from(excerpt.buffer));"""
        subprocess.run(['node','--input-type=module','-e',script,str(segment)],cwd=root,check=True)
        delay=str(round(audio_start*1000))
        subprocess.run([ff,'-y','-loglevel','error','-i',str(video.path()),'-f','f32le','-ar','12000','-ac','1','-i',str(segment),'-filter_complex','[1:a]adelay='+delay+':all=1,apad[a]','-map','0:v','-map','[a]','-shortest','-c:a','aac','-b:a','64k','-c:v','libx264','-preset','veryfast','-crf','21','-pix_fmt','yuv420p','-movflags','+faststart',str(output)],check=True)
        print('Local interactions, JSON export, audio file import, playback, mobile width and no external requests verified.')
        print('Video frames and duration:',imageio_ffmpeg.count_frames_and_secs(str(output)))
        browser.close()
finally:
    server.shutdown()
    server.server_close()
    job.join()
