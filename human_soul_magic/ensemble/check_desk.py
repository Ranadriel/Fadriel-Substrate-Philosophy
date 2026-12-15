"""Exercise the real offline player with a temporary, muted Chromium profile."""
from pathlib import Path
import json
import csv
import wave
from playwright.sync_api import sync_playwright

HERE=Path(__file__).resolve().parent
OUT=HERE.parent/'.local'
QA=OUT/'qa'
QA.mkdir(exist_ok=True,parents=True)


def check(p, path, reference):
    errors=[]
    p.on('pageerror',lambda e: errors.append(str(e)))
    p.on('request',lambda r: errors.append(r.url) if r.url.startswith(('http:','https:')) else None)
    p.set_default_timeout(15000)
    p.goto(path.resolve().as_uri())
    def ready():
        p.wait_for_selector('#play:enabled')
        assert 'failed' not in p.locator('#status').inner_text()
    def press(query):
        p.locator(query).click()
    def slider(query,value):
        p.locator(query).evaluate('''(el,value)=>{
          el.value=value;el.dispatchEvent(new Event("input"));el.dispatchEvent(new Event("change"))
        }''',value)
    def download(query,name):
        with p.expect_download() as d:
            press(query)
        d.value.save_as(QA/name)
    ready()
    assert p.locator('#compare').is_visible()==reference
    assert p.locator('.player').count()==7
    assert p.locator('#total').inner_text().startswith('/ 0:38.47')
    if reference:
        for width in (1260,810,375,320):
            p.set_viewport_size({'width':width,'height':840})
            p.wait_for_timeout(100)
            assert p.evaluate('document.documentElement.scrollWidth')<=width+1
            p.screenshot(path=QA/f'layout-{width}.png', full_page=True)
        p.set_viewport_size({'width':1024,'height':768})
        press('#jump')
        p.wait_for_function("document.querySelector('#seek').valueAsNumber>18.7")
        press('[data-mode=source]')
        assert p.locator('#export').is_disabled()
        for i in range(4):
            press(f'[data-band="{i}"]')
        assert 'Silent' in p.locator('#status').inner_text()
        press('#bandAll')
        press('[data-mode=guided]')
        assert 'Contour' in p.locator('#status').inner_text()
        press('[data-mode=score]')
        assert p.locator('#play').get_attribute('aria-label')=='Pause'
        press('#play')
        assert p.locator('#play').get_attribute('aria-label')=='Play'
    press('#back')
    press('#play')
    p.wait_for_function("document.querySelector('#seek').valueAsNumber>0.12")
    p.keyboard.press('t')
    press('#loop')
    assert p.locator('#loop').get_attribute('aria-pressed')=='true'
    press('#play')
    p.locator('.taps summary').click()
    download('#saveTaps','taps.csv')
    with (QA/'taps.csv').open() as f:
        tap=next(csv.DictReader(f))
        assert tap['study']=='c01' and tap['version']=='score' and float(tap['time_s'])>.1
    press('#clearTaps')
    press('.player:nth-child(5) .solo')
    assert p.locator('.player:nth-child(5) output').inner_text()=='100%'
    press('#unmute')
    slider('#gap',3);ready()
    slider('#cycles',3);ready()
    press('[data-hold=air]');ready()
    press('#grid button:first-child');ready()
    press('.player:nth-child(2) .mute')
    download('#save','mix.json')
    cfg=json.loads((QA/'mix.json').read_text())
    assert cfg['levels'][1]==0 and cfg['hold']=='air' and cfg['steps'][0]==1.5
    press('#reset');ready()
    p.locator('#settingsFile').set_input_files(QA/'mix.json')
    p.wait_for_function("document.querySelector('#cycles').value==='3'")
    ready()
    download('#export','desk.wav')
    with wave.open(str(QA/'desk.wav')) as audio:
        assert audio.getframerate()==48000 and audio.getnchannels()==2
        assert 32<audio.getnframes()/48000<33
    for key in ('reng','maqsum','filmi','ewe','shona','hands','electronic','c01'):
        p.locator('#piece').select_option(key)
        ready()
        assert p.locator('.player').count()>=3
        assert 'Generated locally' in p.locator('#status').inner_text()
    assert not errors,errors
    print(path.name,'passed',flush=True)


if __name__=='__main__':
    with sync_playwright() as pw:
        browser=pw.chromium.launch(headless=True,args=['--mute-audio'])
        for path in [HERE/'index.html', OUT/'ensemble'/'The Held Beat.html',OUT/'ensemble'/'Private listening desk.html']:
            if path.exists():
                page=browser.new_page(viewport={'width':1260,'height':1000})
                check(page,path,path.name.startswith('Private'))
                page.close()
        browser.close()
