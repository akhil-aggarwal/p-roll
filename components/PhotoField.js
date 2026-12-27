'use client';
import { useEffect, useRef, useState } from 'react';
import { fromFile, shrink, startCamera, stopCamera } from '@/lib/person.mjs';
import { useApp } from './App';

export default function PhotoField({ photo, setPhoto }) {
  const { toast } = useApp(), [live, setLive] = useState(false), cam = useRef(), shot = useRef(), pick = useRef();
  useEffect(() => {
    if (!live) return;
    startCamera(cam.current).catch(e => { console.error(e); setLive(false); toast('Camera did not open. Allow camera access, or use Choose photo.'); });
    return stopCamera;
  }, [live, toast]);
  // The trial page on claude.ai cannot open a live camera, so it uses the phone's own camera button.
  const take = () => window.claude || !navigator.mediaDevices?.getUserMedia ? shot.current.click() : setLive(true);
  const snap = () => { const c = cam.current; if (c.videoWidth) { setPhoto(shrink(c, c.videoWidth, c.videoHeight)); setLive(false); } };
  const file = e => { const f = e.target.files[0]; e.target.value = ''; if (f) fromFile(f).then(setPhoto).catch(x => toast(x.message)); };
  return (
    <div id="photobox">
      {live ? <><video id="cam" ref={cam} playsInline muted /><div className="row"><button type="button" className="main grow" onClick={snap}>Capture</button><button type="button" className="cancel" onClick={() => setLive(false)}>Cancel</button></div></>
        : <div className="row nowrap">{photo ? <img className="face" src={photo} alt="Photo of this person" /> : <div className="face">No photo</div>}
          <div className="stackup"><button type="button" onClick={take}>{photo ? 'Retake photo' : 'Take photo'}</button><button type="button" onClick={() => pick.current.click()}>Choose photo</button>{photo && <button type="button" className="remove" onClick={() => setPhoto('')}>Remove photo</button>}</div></div>}
      <input ref={shot} type="file" accept="image/*" capture="environment" hidden onChange={file} /><input ref={pick} type="file" accept="image/*" hidden onChange={file} />
    </div>
  );
}
