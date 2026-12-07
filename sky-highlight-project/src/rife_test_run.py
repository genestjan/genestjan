import sys, os, time, cv2
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import rife_interp as R
down = float(sys.argv[1]); outd = sys.argv[2]; a0, a1 = int(sys.argv[3]), int(sys.argv[4])
os.makedirs(outd, exist_ok=True)
m = R.load_model(); R.interp(m, R.read('work/plate/f_0100.png', down*4), R.read('work/plate/f_0101.png', down*4), [.5])  # warmup
times = []
for n in range(a0, a1):
    a, b = R.read(f'work/plate/f_{n:04d}.png', down), R.read(f'work/plate/f_{n+1:04d}.png', down)
    t0 = time.time(); outs = R.interp(m, a, b, [.25, .5, .75]); dt = time.time() - t0; times.append(dt / 3)
    for t, o in zip([.25, .5, .75], outs): cv2.imwrite(f'{outd}/i_{n:04d}_{int(t*100):02d}.png', o)
    print(n, f'{dt/3:.2f}s/frame', flush=True)
print('mean s/frame', sum(times)/len(times), 'size', a.shape)
