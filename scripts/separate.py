"""Local-only HDemucs. Input: stereo float32 PCM at 44.1 kHz, output: 4 framed Ogg Opus files."""
from pathlib import Path
import struct
import subprocess as sp
import sys
import time

# Drain the request before loading Torch. Otherwise pipe backpressure can keep
# the HTTP server from observing a cancelled upload until the model is ready.
SR = 44100
if __name__ == '__main__' and '--library' not in sys.argv:
    raw = sys.stdin.buffer.read()
    if not 4*SR*8 <= len(raw) <= 480*SR*8 or len(raw)%8: sys.exit(2)

import numpy as np
import torch
from torchaudio.models import hdemucs_high

BASE = Path(__file__).resolve().parents[1]
device = 'cuda' if torch.cuda.is_available() else 'cpu'
torch.set_num_threads(4)
model = hdemucs_high(sources=['drums','bass','other','vocals'])
model.load_state_dict(torch.load(BASE / '.synk-models/hdemucs_high_trained.pt', map_location='cpu', weights_only=True))
model.eval().to(device)

def ff(args, data=None):
    return sp.run(['ffmpeg','-hide_banner','-v','error',*args],input=data,stdout=sp.PIPE,check=True).stdout

@torch.inference_mode()
def separate(raw):
    audio = torch.from_numpy(np.frombuffer(raw, '<f4').copy().reshape(-1,2).T)
    mono = audio.mean(0)
    mean, std = mono.mean(), mono.std().clamp(min=1e-6)
    x = (audio - mean) / std
    count = x.shape[1]
    result = torch.zeros(4,2,count)
    # One second of overlap with complementary linear ramps, sample-aligned.
    fade = torch.linspace(0,1,SR)
    start_time=time.time()
    for pos in range(0,count,9*SR):
        seg = x[:,pos:pos+10*SR]
        length=seg.shape[1]
        chunk = model(torch.nn.functional.pad(seg,(0,10*SR-length))[None].to(device))[0,:,:,:length].cpu()
        if pos: chunk[:,:,:SR] *= fade[:length]
        if pos+length < count: chunk[:,:,-SR:] *= 1-fade
        result[:,:,pos:pos+length] += chunk
        if pos+length>=count: break
    result *= std
    # Return residual to the accompaniment, reconstructing even instrumental tracks.
    result[2] += audio-result.sum(0)
    print(device,round(time.time()-start_time,1),'sec, RMS',result.square().mean((1,2)).sqrt().tolist(),file=sys.stderr,flush=True)
    for y in result:
        yield ff(['-f','f32le','-ar',str(SR),'-ac','2','-i','pipe:0','-c:a','libopus','-b:a','160k','-f','ogg','pipe:1'],y.T.contiguous().numpy().tobytes())

if __name__ == '__main__':
    if '--library' in sys.argv:
        for i in range(4):
            path = BASE/'public'/'local-audio'/str(i)
            data = ff(['-i',str(path)+'.mp3','-f','f32le','-ar',str(SR),'-ac','2','pipe:1'])
            for layer,blob in enumerate(separate(data)):
                Path(f'{path}-{layer}.ogg').write_bytes(blob)
    else:
        for blob in separate(raw):
            sys.stdout.buffer.write(struct.pack('<I',len(blob)))
            sys.stdout.buffer.write(blob)

