import { memo, useEffect, useRef } from '@teact';
import buildClassName from '../../util/buildClassName';
import styles from './SnowfallEffect.module.scss';
type OwnProps = { intensity: number; count: number; speed: number; size: number; randomSize: boolean; isPreview?: boolean };
type Particle = { x: number; y: number; vx: number; vy: number; scale: number; alpha: number; age: number; life: number; rotation: number; rotationSpeed: number; phase: number; isDot: boolean };
function clamp(value: number, min: number, max: number) { return Math.min(max, Math.max(min, value)); }
const SnowfallEffect = ({ intensity, count, speed, size, randomSize, isPreview }: OwnProps) => {
  const hostRef = useRef<HTMLDivElement>();
  const canvasRef = useRef<HTMLCanvasElement>();
  useEffect(() => {
    const host = hostRef.current; const canvas = canvasRef.current;
    const context = canvas && canvas.getContext('2d', { alpha: true });
    if (!host || !canvas || !context) return undefined;
    const particles: Particle[] = []; let frameId = 0; let lastTime = 0; let spawnBudget = 0;
    let width = 0; let height = 0; let pixelRatio = 1;
    const maxParticles = clamp(Math.round(count), 0, 240);
    const density = clamp(intensity, 0, 100) / 100;
    const speedFactor = clamp(speed, 10, 250) / 100;
    const baseSize = clamp(size, 25, 250) / 100;
    function resize() {
      const target = isPreview ? host : host.closest<HTMLElement>('.MessageList');
      const bounds = target?.getBoundingClientRect();
      if (!bounds) return;
      const nextWidth = Math.max(1, bounds.width); const nextHeight = Math.max(1, bounds.height);
      const nextRatio = Math.min(window.devicePixelRatio || 1, 2);
      canvas.style.position = 'absolute'; canvas.style.left = '0'; canvas.style.top = '0';
      canvas.style.width = nextWidth + 'px'; canvas.style.height = nextHeight + 'px';
      if (Math.abs(nextWidth-width)<1 && Math.abs(nextHeight-height)<1 && nextRatio===pixelRatio) return;
      width = nextWidth; height = nextHeight; pixelRatio = nextRatio;
      canvas.width = Math.max(1, Math.round(width * pixelRatio));
      canvas.height = Math.max(1, Math.round(height * pixelRatio));
      context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    }
    function makeParticle(initial = false): Particle {
      const scale = randomSize ? 0.55 + Math.random() * 1.1 : 1;
      const particleSize = baseSize * scale;
      const x = Math.random() * width;
      const y = initial ? Math.random() * height : -particleSize * 2;
      const vy = (40 + Math.random() * 60) * speedFactor;
      // Each flake gets its own lifetime, based on the distance to the bottom.
      // Short-lived flakes fade out early; longer-lived ones can cross the whole chat.
      const remainingDistance = Math.max(0, height - y + particleSize * 7);
      const fullFallTime = (remainingDistance / Math.max(1, vy)) * 1000;
      const life = Math.max(1200, fullFallTime * (0.18 + Math.random() * 1.5));
      return {
        x, y,
        vx: (Math.random() - 0.5) * 12,
        vy,
        scale: particleSize,
        alpha: 0.36 + Math.random() * 0.42,
        age: initial ? Math.random() * Math.min(900, life * 0.08) : 0,
        life,
        rotation: Math.random() * Math.PI * 2,
        rotationSpeed: (Math.random() - 0.5) * 0.7,
        phase: Math.random() * Math.PI * 2,
        isDot: Math.random() < 0.14,
      };
    }
    function drawFlake(p: Particle, opacity: number) {
      context.save(); context.translate(p.x,p.y); context.rotate(p.rotation); context.globalAlpha=opacity;
      context.strokeStyle='rgba(255,255,255,.96)'; context.lineWidth=Math.max(.65,p.scale*.12); context.lineCap='round';
      const radius=Math.max(2.2,p.scale*3.2);
      for(let arm=0;arm<6;arm++){
        const angle=Math.PI*2*arm/6; context.beginPath(); context.moveTo(0,0);
        context.lineTo(Math.cos(angle)*radius,Math.sin(angle)*radius); context.stroke();
        const distance=radius*.62; const bx=Math.cos(angle)*distance; const by=Math.sin(angle)*distance; const length=radius*.33;
        for(const direction of [-1,1]){ context.beginPath(); context.moveTo(bx,by);
          context.lineTo(bx-Math.cos(angle+direction*.78)*length,by-Math.sin(angle+direction*.78)*length); context.stroke(); }
      } context.restore();
    }
    function draw(p: Particle) {
      const opacity=p.alpha*Math.min(clamp(p.age/450,0,1),clamp((p.life-p.age)/850,0,1)); if(opacity<=.01)return;
      if(p.isDot){ context.save(); context.globalAlpha=opacity; context.fillStyle='#fff'; context.beginPath();
        context.arc(p.x,p.y,Math.max(.65,p.scale*.85),0,Math.PI*2); context.fill(); context.restore();
      } else drawFlake(p,opacity);
    }
    resize(); const observerTarget = isPreview ? host : host.closest<HTMLElement>('.MessageList');
    const observer=typeof ResizeObserver!=='undefined'&&observerTarget?new ResizeObserver(resize):undefined;
    if(observerTarget)observer?.observe(observerTarget); window.addEventListener('resize',resize);
    const startCount=Math.min(maxParticles,Math.round(maxParticles*density*.52));
    for(let i=0;i<startCount;i++)particles.push(makeParticle(true));
    function animate(time:number){
      const delta=lastTime?Math.min(34,time-lastTime):16; lastTime=time; resize(); context.clearRect(0,0,width,height);
      if(document.visibilityState==='visible'&&density>0&&maxParticles>0){
        spawnBudget = Math.min(maxParticles, spawnBudget + (delta * maxParticles * density) / 6500);
        while (spawnBudget >= 1) {
          spawnBudget -= 1;
          if (particles.length < maxParticles) particles.push(makeParticle());
        }
        for(let i=particles.length-1;i>=0;i--){const p=particles[i]; p.age+=delta;
          p.x+=(p.vx+Math.sin(p.age/650+p.phase)*3)*delta/1000; p.y+=p.vy*delta/1000;
          p.rotation+=p.rotationSpeed*delta/1000; draw(p);
          if(p.age>=p.life||p.y>height+p.scale*6)particles.splice(i,1);
        }
      }
      frameId=window.requestAnimationFrame(animate);
    }
    frameId=window.requestAnimationFrame(animate);
    return ()=>{window.cancelAnimationFrame(frameId);observer?.disconnect();window.removeEventListener('resize',resize);particles.length=0;context.clearRect(0,0,width,height);};
  },[count,intensity,isPreview,randomSize,size,speed]);
  return <div ref={hostRef} className={buildClassName(styles.root,isPreview?styles.preview:styles.chat)} aria-hidden="true">
    <canvas ref={canvasRef} className={styles.canvas} />
  </div>;
};
export default memo(SnowfallEffect);