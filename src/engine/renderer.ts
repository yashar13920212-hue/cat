import {
  CatEntity,
  DogEntity,
  FloatingText,
  MouseEntity,
  Obstacle,
  Particle,
  PawPrint,
  PickupItem,
} from '../types/game';
import { ARENA_H, ARENA_W, WALL_PAD } from './constants';

export interface RenderWorldState {
  time: number;
  cat: CatEntity;
  mice: MouseEntity[];
  dogs: DogEntity[];
  obstacles: Obstacle[];
  pickups: PickupItem[];
  particles: Particle[];
  floatingTexts: FloatingText[];
  pawPrints: PawPrint[];
  pointerTarget: { x: number; y: number; active: boolean };
  screenShake: number;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function drawGardenBackground(ctx: CanvasRenderingContext2D, time: number) {
  // Base lawn
  ctx.fillStyle = '#335330';
  ctx.fillRect(0, 0, ARENA_W, ARENA_H);

  // Subtle mowed grass stripes
  const stripeW = 65;
  for (let x = 0; x < ARENA_W; x += stripeW * 2) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.03)';
    ctx.fillRect(x, 0, stripeW, ARENA_H);
  }

  // Central cobblestone garden patio
  const cx = ARENA_W / 2;
  const cy = ARENA_H / 2;
  ctx.save();
  ctx.fillStyle = '#4B5742';
  ctx.beginPath();
  ctx.ellipse(cx, cy, 142, 96, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = 'rgba(229, 217, 195, 0.22)';
  ctx.lineWidth = 3;
  ctx.stroke();

  // Inner patio stones
  const stones = [
    { dx: 0, dy: 0, rx: 32, ry: 22 },
    { dx: -56, dy: -22, rx: 24, ry: 17 },
    { dx: 56, dy: -22, rx: 24, ry: 17 },
    { dx: -56, dy: 24, rx: 24, ry: 17 },
    { dx: 56, dy: 24, rx: 24, ry: 17 },
    { dx: 0, dy: -50, rx: 28, ry: 16 },
    { dx: 0, dy: 50, rx: 28, ry: 16 },
  ];
  for (const s of stones) {
    ctx.fillStyle = 'rgba(218, 208, 186, 0.16)';
    ctx.beginPath();
    ctx.ellipse(cx + s.dx, cy + s.dy, s.rx, s.ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Decorative tiny clover/grass tufts
  ctx.fillStyle = 'rgba(134, 185, 108, 0.25)';
  const tufts = [
    [130, 95], [340, 82], [650, 96], [910, 110],
    [150, 530], [390, 540], [670, 520], [890, 515],
    [325, 290], [715, 315],
  ];
  for (const [tx, ty] of tufts) {
    ctx.beginPath();
    ctx.arc(tx, ty, 3, 0, Math.PI * 2);
    ctx.arc(tx + 6, ty + 2, 2.5, 0, Math.PI * 2);
    ctx.arc(tx + 3, ty - 4, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Wooden garden fence perimeter
  ctx.fillStyle = '#5D4029';
  ctx.fillRect(0, 0, ARENA_W, WALL_PAD);
  ctx.fillRect(0, ARENA_H - WALL_PAD, ARENA_W, WALL_PAD);
  ctx.fillRect(0, 0, WALL_PAD, ARENA_H);
  ctx.fillRect(ARENA_W - WALL_PAD, 0, WALL_PAD, ARENA_H);

  // Fence plank highlights
  ctx.fillStyle = '#7A5638';
  for (let x = 16; x < ARENA_W - 16; x += 48) {
    ctx.fillRect(x, 4, 34, WALL_PAD - 8);
    ctx.fillRect(x, ARENA_H - WALL_PAD + 4, 34, WALL_PAD - 8);
  }
  for (let y = 16; y < ARENA_H - 16; y += 48) {
    ctx.fillRect(4, y, WALL_PAD - 8, 34);
    ctx.fillRect(ARENA_W - WALL_PAD + 4, y, WALL_PAD - 8, 34);
  }

  // Inner fence shadow
  ctx.strokeStyle = 'rgba(16, 28, 16, 0.45)';
  ctx.lineWidth = 6;
  ctx.strokeRect(WALL_PAD, WALL_PAD, ARENA_W - WALL_PAD * 2, ARENA_H - WALL_PAD * 2);

  // Corner flower accents on fence
  const flowerColors = ['#F59E0B', '#F43F5E', '#FBBF24', '#FB7185'];
  const corners = [
    [WALL_PAD + 14, WALL_PAD + 14],
    [ARENA_W - WALL_PAD - 14, WALL_PAD + 14],
    [WALL_PAD + 14, ARENA_H - WALL_PAD - 14],
    [ARENA_W - WALL_PAD - 14, ARENA_H - WALL_PAD - 14],
  ];
  corners.forEach(([fx, fy], idx) => {
    const sway = Math.sin(time * 2 + idx) * 1.2;
    ctx.fillStyle = '#2F5E2E';
    ctx.beginPath();
    ctx.arc(fx, fy, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = flowerColors[idx];
    ctx.beginPath();
    ctx.arc(fx + sway, fy, 5, 0, Math.PI * 2);
    ctx.fill();
  });
}

function drawSolidObstacles(ctx: CanvasRenderingContext2D, obstacles: Obstacle[]) {
  for (const obs of obstacles) {
    if (!obs.solid) continue;

    // Ground shadow
    ctx.fillStyle = 'rgba(12, 22, 12, 0.34)';
    drawRoundedRect(ctx, obs.x + 4, obs.y + 7, obs.w, obs.h, 12);
    ctx.fill();

    if (obs.kind === 'crate') {
      // Wooden crate
      ctx.fillStyle = '#9C6B3F';
      drawRoundedRect(ctx, obs.x, obs.y, obs.w, obs.h, 10);
      ctx.fill();

      ctx.strokeStyle = '#52341A';
      ctx.lineWidth = 3;
      ctx.stroke();

      // Inner plank frame
      ctx.fillStyle = '#B5804D';
      drawRoundedRect(ctx, obs.x + 8, obs.y + 8, obs.w - 16, obs.h - 16, 5);
      ctx.fill();

      // Diagonal brace
      ctx.strokeStyle = '#7B502B';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(obs.x + 11, obs.y + 11);
      ctx.lineTo(obs.x + obs.w - 11, obs.y + obs.h - 11);
      ctx.stroke();

      // Corner nails
      ctx.fillStyle = '#3B2818';
      const nails = [
        [obs.x + 6, obs.y + 6],
        [obs.x + obs.w - 6, obs.y + 6],
        [obs.x + 6, obs.y + obs.h - 6],
        [obs.x + obs.w - 6, obs.y + obs.h - 6],
      ];
      for (const [nx, ny] of nails) {
        ctx.beginPath();
        ctx.arc(nx, ny, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (obs.kind === 'stone') {
      // Mossy garden stone / fountain planter
      ctx.fillStyle = '#737B78';
      drawRoundedRect(ctx, obs.x, obs.y, obs.w, obs.h, 18);
      ctx.fill();

      ctx.strokeStyle = '#3F4643';
      ctx.lineWidth = 3;
      ctx.stroke();

      // Top highlight
      ctx.fillStyle = '#8F9894';
      drawRoundedRect(ctx, obs.x + 7, obs.y + 6, obs.w - 18, obs.h - 18, 12);
      ctx.fill();

      // Moss patches
      ctx.fillStyle = '#4B7B42';
      ctx.beginPath();
      ctx.ellipse(obs.x + 18, obs.y + 16, 10, 6, 0.3, 0, Math.PI * 2);
      ctx.ellipse(obs.x + obs.w - 18, obs.y + obs.h - 15, 11, 6, -0.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawBushes(ctx: CanvasRenderingContext2D, obstacles: Obstacle[], cat: CatEntity, time: number) {
  for (const obs of obstacles) {
    if (obs.kind !== 'bush') continue;

    const cx = obs.x + obs.w / 2;
    const cy = obs.y + obs.h / 2;
    const catInside =
      cat.x > obs.x - 10 &&
      cat.x < obs.x + obs.w + 10 &&
      cat.y > obs.y - 10 &&
      cat.y < obs.y + obs.h + 10;

    ctx.save();
    ctx.globalAlpha = catInside ? 0.56 : 0.94;

    // Shadow
    ctx.fillStyle = 'rgba(10, 24, 12, 0.3)';
    ctx.beginPath();
    ctx.ellipse(cx + 3, cy + 8, obs.w * 0.48, obs.h * 0.44, 0, 0, Math.PI * 2);
    ctx.fill();

    // Leafy clusters
    const rustle = catInside ? Math.sin(time * 16) * 2 : Math.sin(time * 2 + obs.id) * 1;
    const blobs = [
      { dx: -obs.w * 0.22, dy: -obs.h * 0.1, r: obs.h * 0.34, c: '#265327' },
      { dx: obs.w * 0.22, dy: -obs.h * 0.08, r: obs.h * 0.33, c: '#2B5E2D' },
      { dx: -obs.w * 0.14, dy: obs.h * 0.16, r: obs.h * 0.31, c: '#2E6630' },
      { dx: obs.w * 0.16, dy: obs.h * 0.14, r: obs.h * 0.31, c: '#285A2A' },
      { dx: 0, dy: 0, r: obs.h * 0.39, c: '#357438' },
    ];
    for (const b of blobs) {
      ctx.fillStyle = b.c;
      ctx.beginPath();
      ctx.arc(cx + b.dx + rustle, cy + b.dy, b.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Berry / flower highlights
    ctx.fillStyle = '#FCD34D';
    ctx.beginPath();
    ctx.arc(cx - 12 + rustle, cy - 8, 3, 0, Math.PI * 2);
    ctx.arc(cx + 15 + rustle, cy + 9, 2.8, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }
}

function drawPickups(ctx: CanvasRenderingContext2D, pickups: PickupItem[], time: number) {
  for (const item of pickups) {
    const bob = Math.sin(time * 5 + item.bobPhase) * 3;
    const blink = item.lifeTimer < 3 ? Math.sin(time * 18) > 0 : true;
    if (!blink) continue;

    ctx.save();
    ctx.translate(item.x, item.y + bob);

    // Glow halo
    ctx.fillStyle = item.kind === 'milk' ? 'rgba(255, 255, 255, 0.22)' : 'rgba(16, 185, 129, 0.26)';
    ctx.beginPath();
    ctx.arc(0, 0, item.radius + 7, 0, Math.PI * 2);
    ctx.fill();

    if (item.kind === 'milk') {
      // Milk bowl
      ctx.fillStyle = '#DC2626';
      ctx.beginPath();
      ctx.ellipse(0, 4, 15, 10, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#7F1D1D';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.ellipse(0, 0, 13, 8, 0, 0, Math.PI * 2);
      ctx.fill();

      // Tiny heart on rim
      ctx.fillStyle = '#EF4444';
      ctx.font = 'bold 11px Vazirmatn, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('♥', 0, -13);
    } else {
      // Catnip leaf / energy star
      ctx.fillStyle = '#10B981';
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3 + time * 1.5;
        const r = i % 2 === 0 ? 15 : 8;
        const px = Math.cos(a) * r;
        const py = Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#065F46';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = '#D1FAE5';
      ctx.beginPath();
      ctx.arc(0, 0, 4, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }
}

function drawMouse(ctx: CanvasRenderingContext2D, mouse: MouseEntity, time: number) {
  ctx.save();
  ctx.translate(mouse.x, mouse.y);

  // Blink warning before timed reward mice disappear
  if (mouse.maxLife !== null && mouse.maxLife - mouse.lifeTimer < 2.2) {
    if (Math.sin(time * 22) < 0) {
      ctx.globalAlpha = 0.45;
    }
  }

  // Reward aura behind special mice
  if (mouse.kind === 'speed_reward') {
    ctx.fillStyle = 'rgba(16, 185, 129, 0.24)';
    ctx.beginPath();
    ctx.arc(0, 0, mouse.radius + 9 + Math.sin(time * 10) * 2, 0, Math.PI * 2);
    ctx.fill();
  } else if (mouse.kind === 'golden_reward') {
    ctx.fillStyle = 'rgba(250, 204, 21, 0.26)';
    ctx.beginPath();
    ctx.arc(0, 0, mouse.radius + 10 + Math.sin(time * 8) * 2, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.rotate(mouse.angle);

  // Speed lines behind speed_reward mouse
  if (mouse.kind === 'speed_reward') {
    ctx.strokeStyle = 'rgba(110, 231, 183, 0.85)';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    [-6, 0, 6].forEach((offset, idx) => {
      const len = 10 + ((time * 30 + idx * 5) % 8);
      ctx.beginPath();
      ctx.moveTo(-mouse.radius - 6, offset);
      ctx.lineTo(-mouse.radius - 6 - len, offset);
      ctx.stroke();
    });
  }

  // Shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
  ctx.beginPath();
  ctx.ellipse(-1, 3, mouse.radius + 2, mouse.radius * 0.72, 0, 0, Math.PI * 2);
  ctx.fill();

  // Wiggly tail
  const tailWave = Math.sin(mouse.stepPhase * 1.7) * 5;
  ctx.strokeStyle =
    mouse.kind === 'golden_reward'
      ? '#FBBF24'
      : mouse.kind === 'speed_reward'
        ? '#6EE7B7'
        : '#F4A6B8';
  ctx.lineWidth = 2.6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-mouse.radius + 2, 0);
  ctx.quadraticCurveTo(-mouse.radius - 9, tailWave, -mouse.radius - 17, -tailWave * 0.6);
  ctx.stroke();

  // Body color by kind
  let bodyColor = '#94A3B8';
  let strokeColor = '#475569';
  let earInner = '#FDA4AF';
  if (mouse.kind === 'agile') {
    bodyColor = '#A16207';
    strokeColor = '#713F12';
    earInner = '#FDBA74';
  } else if (mouse.kind === 'speed_reward') {
    bodyColor = '#10B981';
    strokeColor = '#065F46';
    earInner = '#A7F3D0';
  } else if (mouse.kind === 'golden_reward') {
    bodyColor = '#FACC15';
    strokeColor = '#B45309';
    earInner = '#FEF08A';
  }

  // Body oval
  ctx.fillStyle = bodyColor;
  ctx.beginPath();
  ctx.ellipse(0, 0, mouse.radius + 3, mouse.radius * 0.78, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = strokeColor;
  ctx.lineWidth = 2;
  ctx.stroke();

  // Racing stripe on agile/speed mice or shimmer on golden
  if (mouse.kind === 'speed_reward') {
    ctx.strokeStyle = '#ECFDF5';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-mouse.radius * 0.6, 0);
    ctx.lineTo(mouse.radius * 0.4, 0);
    ctx.stroke();
  } else if (mouse.kind === 'golden_reward') {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
    const sx = Math.cos(time * 6 + mouse.id) * 6;
    const sy = Math.sin(time * 6 + mouse.id) * 5;
    ctx.beginPath();
    ctx.arc(sx, sy, 2.3, 0, Math.PI * 2);
    ctx.fill();
  }

  // Ears
  const earX = mouse.radius * 0.28;
  const earY = mouse.radius * 0.62;
  [-1, 1].forEach((side) => {
    ctx.fillStyle = bodyColor;
    ctx.beginPath();
    ctx.arc(earX, side * earY, 5.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = 1.6;
    ctx.stroke();

    ctx.fillStyle = earInner;
    ctx.beginPath();
    ctx.arc(earX + 0.5, side * earY, 2.7, 0, Math.PI * 2);
    ctx.fill();
  });

  // Pink nose
  ctx.fillStyle = '#FB7185';
  ctx.beginPath();
  ctx.arc(mouse.radius + 3, 0, 2.6, 0, Math.PI * 2);
  ctx.fill();

  // Eyes
  ctx.fillStyle = '#0F172A';
  ctx.beginPath();
  ctx.arc(mouse.radius * 0.58, -3.5, 1.8, 0, Math.PI * 2);
  ctx.arc(mouse.radius * 0.58, 3.5, 1.8, 0, Math.PI * 2);
  ctx.fill();

  // Whiskers
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.7)';
  ctx.lineWidth = 1;
  [-1, 1].forEach((side) => {
    ctx.beginPath();
    ctx.moveTo(mouse.radius + 1, side * 2);
    ctx.lineTo(mouse.radius + 7, side * 7);
    ctx.moveTo(mouse.radius, side * 2.5);
    ctx.lineTo(mouse.radius + 5, side * 8.5);
    ctx.stroke();
  });

  ctx.restore();

  // Reward badge or panic indicator (!) above mouse
  if (mouse.kind === 'speed_reward' || mouse.kind === 'golden_reward') {
    ctx.save();
    ctx.fillStyle = mouse.kind === 'speed_reward' ? '#6EE7B7' : '#FDE047';
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 3;
    ctx.font = 'bold 12px Vazirmatn, sans-serif';
    ctx.textAlign = 'center';
    const badge = mouse.kind === 'speed_reward' ? '⚡' : '★';
    ctx.strokeText(badge, mouse.x, mouse.y - mouse.radius - 8);
    ctx.fillText(badge, mouse.x, mouse.y - mouse.radius - 8);
    ctx.restore();
  } else if (mouse.panicTimer > 0) {
    ctx.save();
    ctx.fillStyle = '#FEF08A';
    ctx.strokeStyle = '#78350F';
    ctx.lineWidth = 3;
    ctx.font = 'bold 14px Vazirmatn, sans-serif';
    ctx.textAlign = 'center';
    ctx.strokeText('!', mouse.x, mouse.y - mouse.radius - 8);
    ctx.fillText('!', mouse.x, mouse.y - mouse.radius - 8);
    ctx.restore();
  }
}

function drawCat(ctx: CanvasRenderingContext2D, cat: CatEntity, dogNearby: boolean, time: number) {
  ctx.save();
  ctx.translate(cat.x, cat.y);

  // Invulnerability flicker
  if (cat.invulnTimer > 0 && Math.sin(time * 28) < 0) {
    ctx.globalAlpha = 0.45;
  }

  // Active temporary speed boost aura
  if (cat.speedBoostTimer > 0) {
    ctx.strokeStyle = 'rgba(52, 211, 153, 0.85)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, cat.radius + 7 + Math.sin(time * 14) * 2, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Active temporary double score aura
  if (cat.doubleScoreTimer > 0) {
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.85)';
    ctx.lineWidth = 2.5;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.arc(0, 0, cat.radius + 12, time * 2, time * 2 + Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Dash claw-swipe trail
  if (cat.dashTimer > 0) {
    ctx.save();
    ctx.rotate(cat.angle);
    ctx.strokeStyle = 'rgba(255, 247, 237, 0.85)';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    [-8, 0, 8].forEach((offset) => {
      ctx.beginPath();
      ctx.moveTo(cat.radius + 4, offset);
      ctx.lineTo(cat.radius + 18, offset * 1.1);
      ctx.stroke();
    });
    ctx.restore();
  }

  ctx.rotate(cat.angle);

  const stretch = cat.dashTimer > 0 ? 1.18 : cat.pounceScale;
  ctx.scale(stretch, 2 - stretch);

  // Drop shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
  ctx.beginPath();
  ctx.ellipse(-2, 4, cat.radius + 3, cat.radius * 0.88, 0, 0, Math.PI * 2);
  ctx.fill();

  // Swaying striped tail
  const tailSway = Math.sin(cat.tailPhase) * 9;
  ctx.strokeStyle = '#EA580C';
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-cat.radius + 3, 0);
  ctx.quadraticCurveTo(-cat.radius - 13, tailSway, -cat.radius - 23, -tailSway * 0.55);
  ctx.stroke();

  ctx.strokeStyle = '#9A3412';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  // Animated front paws
  const pawStep = Math.sin(cat.stepPhase) * 4;
  ctx.fillStyle = '#FFF7ED';
  ctx.beginPath();
  ctx.arc(cat.radius * 0.7 + pawStep, -9, 4.8, 0, Math.PI * 2);
  ctx.arc(cat.radius * 0.7 - pawStep, 9, 4.8, 0, Math.PI * 2);
  ctx.fill();

  // Cat body
  ctx.fillStyle = '#F97316';
  ctx.beginPath();
  ctx.ellipse(-2, 0, cat.radius + 1, cat.radius * 0.85, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#7C2D12';
  ctx.lineWidth = 2.4;
  ctx.stroke();

  // Tabby back stripes
  ctx.strokeStyle = '#C2410C';
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  [-8, -1, 6].forEach((sx) => {
    ctx.beginPath();
    ctx.moveTo(sx, -8);
    ctx.lineTo(sx - 2, 8);
    ctx.stroke();
  });

  // Cat head
  ctx.fillStyle = '#FB923C';
  ctx.beginPath();
  ctx.arc(9, 0, 14.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#7C2D12';
  ctx.lineWidth = 2.2;
  ctx.stroke();

  // Pointed ears
  [-1, 1].forEach((side) => {
    ctx.fillStyle = '#F97316';
    ctx.beginPath();
    ctx.moveTo(4, side * 9);
    ctx.lineTo(0, side * 20);
    ctx.lineTo(13, side * 12);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#7C2D12';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = '#FDA4AF';
    ctx.beginPath();
    ctx.moveTo(5, side * 11);
    ctx.lineTo(2.5, side * 17.5);
    ctx.lineTo(10.5, side * 12.5);
    ctx.closePath();
    ctx.fill();
  });

  // Expressive eyes
  const eyeRadius = dogNearby ? 4.2 : 3.4;
  [-1, 1].forEach((side) => {
    ctx.fillStyle = '#FEF08A';
    ctx.beginPath();
    ctx.arc(15, side * 5.6, eyeRadius, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#0F172A';
    ctx.beginPath();
    ctx.ellipse(16, side * 5.6, dogNearby ? 1.5 : 2.1, eyeRadius * 0.72, 0, 0, Math.PI * 2);
    ctx.fill();
  });

  // Little pink nose
  ctx.fillStyle = '#FB7185';
  ctx.beginPath();
  ctx.arc(21.5, 0, 2.4, 0, Math.PI * 2);
  ctx.fill();

  // Whiskers
  ctx.strokeStyle = '#FFF7ED';
  ctx.lineWidth = 1.3;
  [-1, 1].forEach((side) => {
    ctx.beginPath();
    ctx.moveTo(18, side * 4);
    ctx.lineTo(22, side * 12);
    ctx.moveTo(16, side * 5);
    ctx.lineTo(18, side * 13.5);
    ctx.stroke();
  });

  ctx.restore();

  // Bush stealth indicator badge
  if (cat.inBush) {
    ctx.save();
    ctx.fillStyle = 'rgba(20, 83, 45, 0.88)';
    drawRoundedRect(ctx, cat.x - 24, cat.y - cat.radius - 26, 48, 18, 6);
    ctx.fill();
    ctx.fillStyle = '#BBF7D0';
    ctx.font = '600 11px Vazirmatn, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('پنهان', cat.x, cat.y - cat.radius - 13);
    ctx.restore();
  }
}

function drawDog(ctx: CanvasRenderingContext2D, dog: DogEntity, time: number) {
  // Draw edge warning indicator if dog is still in WARNING state
  if (dog.state === 'WARNING') {
    const pulse = 0.55 + Math.sin(time * 18) * 0.45;
    ctx.save();
    ctx.translate(dog.gateX, dog.gateY);

    // Pulsing danger halo
    ctx.fillStyle = `rgba(220, 38, 38, ${0.28 + pulse * 0.35})`;
    ctx.beginPath();
    ctx.arc(0, 0, 34 + pulse * 10, 0, Math.PI * 2);
    ctx.fill();

    // Inner warning sign
    ctx.fillStyle = '#DC2626';
    ctx.beginPath();
    ctx.arc(0, 0, 19, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#FEF2F2';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 20px Vazirmatn, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('!', 0, 1);
    ctx.restore();
    return;
  }

  // Telegraph lunge direction line when crouching to lunge
  if (dog.state === 'LUNGING_PREP') {
    ctx.save();
    ctx.strokeStyle = 'rgba(239, 68, 68, 0.65)';
    ctx.lineWidth = 4;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.moveTo(dog.x, dog.y);
    ctx.lineTo(dog.x + dog.lungeDirX * 150, dog.y + dog.lungeDirY * 150);
    ctx.stroke();
    ctx.restore();
  }

  ctx.save();
  ctx.translate(dog.x, dog.y);
  ctx.rotate(dog.angle);

  const isDoberman = dog.variant === 'doberman';
  const furColor = isDoberman ? '#292524' : '#854D27';
  const snoutColor = isDoberman ? '#B45309' : '#B47B56';
  const outlineColor = '#1C1917';

  // Aggressive shake while lunging
  const scale = dog.state === 'LUNGING' ? 1.1 : dog.state === 'LUNGING_PREP' ? 0.92 : 1;
  ctx.scale(scale, scale);

  // Drop shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
  ctx.beginPath();
  ctx.ellipse(-2, 5, dog.radius + 5, dog.radius * 0.9, 0, 0, Math.PI * 2);
  ctx.fill();

  // Stubby wagging / tense tail
  const tailShake = Math.sin(dog.stepPhase * 2) * 4;
  ctx.strokeStyle = furColor;
  ctx.lineWidth = 8;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-dog.radius, 0);
  ctx.lineTo(-dog.radius - 13, tailShake);
  ctx.stroke();

  // Broad muscular body
  ctx.fillStyle = furColor;
  ctx.beginPath();
  ctx.ellipse(-3, 0, dog.radius + 2, dog.radius * 0.9, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = outlineColor;
  ctx.lineWidth = 2.8;
  ctx.stroke();

  // Red spiked collar
  ctx.strokeStyle = '#DC2626';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(8, 0, 17, -Math.PI * 0.45, Math.PI * 0.45);
  ctx.stroke();

  // Silver spikes on collar
  ctx.fillStyle = '#E2E8F0';
  [-11, 0, 11].forEach((sy) => {
    ctx.beginPath();
    ctx.arc(17, sy, 2.4, 0, Math.PI * 2);
    ctx.fill();
  });

  // Big chunky dog head
  ctx.fillStyle = furColor;
  ctx.beginPath();
  ctx.arc(12, 0, 18, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = outlineColor;
  ctx.lineWidth = 2.6;
  ctx.stroke();

  // Floppy or pointed ears
  [-1, 1].forEach((side) => {
    ctx.fillStyle = isDoberman ? '#1C1917' : '#5C3317';
    ctx.beginPath();
    if (isDoberman) {
      ctx.moveTo(6, side * 12);
      ctx.lineTo(1, side * 25);
      ctx.lineTo(16, side * 14);
    } else {
      ctx.ellipse(7, side * 16, 7, 5, side * 0.4, 0, Math.PI * 2);
    }
    ctx.fill();
    ctx.strokeStyle = outlineColor;
    ctx.lineWidth = 2;
    ctx.stroke();
  });

  // Broad snout + snapping teeth
  const jawOpen = dog.state === 'LUNGING' || dog.barkBubbleTimer > 0 ? 4 : Math.abs(Math.sin(time * 9)) * 2;
  ctx.fillStyle = snoutColor;
  ctx.beginPath();
  ctx.ellipse(23 + jawOpen * 0.4, 0, 10, 11, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = outlineColor;
  ctx.lineWidth = 2;
  ctx.stroke();

  // Sharp white fangs
  ctx.fillStyle = '#FFFFFF';
  [-5, 5].forEach((fy) => {
    ctx.beginPath();
    ctx.moveTo(27, fy - 2);
    ctx.lineTo(32 + jawOpen * 0.5, fy);
    ctx.lineTo(27, fy + 2);
    ctx.closePath();
    ctx.fill();
  });

  // Black nose
  ctx.fillStyle = '#09090B';
  ctx.beginPath();
  ctx.ellipse(30, 0, 3.8, 4.6, 0, 0, Math.PI * 2);
  ctx.fill();

  // Furious glowing eyes & furrowed brows
  [-1, 1].forEach((side) => {
    ctx.fillStyle = '#FEF2F2';
    ctx.beginPath();
    ctx.arc(17, side * 7, 3.8, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#DC2626';
    ctx.beginPath();
    ctx.arc(18.2, side * 7, 2, 0, Math.PI * 2);
    ctx.fill();

    // Angry slanted brow
    ctx.strokeStyle = '#09090B';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(13, side * 10);
    ctx.lineTo(20, side * 4);
    ctx.stroke();
  });

  ctx.restore();

  // Comic bark bubble ("هاپ!")
  if (dog.barkBubbleTimer > 0) {
    ctx.save();
    const bx = dog.x + 26;
    const by = dog.y - dog.radius - 18;
    ctx.fillStyle = '#FEF2F2';
    ctx.strokeStyle = '#DC2626';
    ctx.lineWidth = 2;
    drawRoundedRect(ctx, bx - 22, by - 13, 44, 24, 9);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#B91C1C';
    ctx.font = 'bold 13px Vazirmatn, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('هاپ!', bx, by);
    ctx.restore();
  }
}

export function renderGameWorld(ctx: CanvasRenderingContext2D, world: RenderWorldState) {
  ctx.save();

  // Screen shake on hit/bark
  if (world.screenShake > 0.2) {
    const sx = (Math.random() - 0.5) * world.screenShake;
    const sy = (Math.random() - 0.5) * world.screenShake;
    ctx.translate(sx, sy);
  }

  drawGardenBackground(ctx, world.time);

  // Paw prints on grass
  for (const p of world.pawPrints) {
    const alpha = Math.max(0, (p.life / p.maxLife) * 0.25);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.angle);
    ctx.fillStyle = p.isDog ? `rgba(62, 32, 16, ${alpha})` : `rgba(20, 35, 20, ${alpha})`;
    ctx.beginPath();
    ctx.arc(0, -3, p.isDog ? 2.8 : 2, 0, Math.PI * 2);
    ctx.arc(0, 3, p.isDog ? 2.8 : 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Pointer/Touch steering indicator
  if (world.pointerTarget.active) {
    ctx.save();
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.55)';
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(world.cat.x, world.cat.y);
    ctx.lineTo(world.pointerTarget.x, world.pointerTarget.y);
    ctx.stroke();

    ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(251, 191, 36, 0.28)';
    ctx.beginPath();
    ctx.arc(world.pointerTarget.x, world.pointerTarget.y, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.8)';
    ctx.stroke();
    ctx.restore();
  }

  drawSolidObstacles(ctx, world.obstacles);
  drawPickups(ctx, world.pickups, world.time);

  for (const mouse of world.mice) {
    drawMouse(ctx, mouse, world.time);
  }

  const dogNearby = world.dogs.some(
    (d) => d.state !== 'WARNING' && Math.hypot(d.x - world.cat.x, d.y - world.cat.y) < 230
  );
  drawCat(ctx, world.cat, dogNearby, world.time);

  for (const dog of world.dogs) {
    drawDog(ctx, dog, world.time);
  }

  // Bushes drawn over entities for cozy stealth overlap
  drawBushes(ctx, world.obstacles, world.cat, world.time);

  // Particles
  for (const pt of world.particles) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, (pt.life / pt.maxLife) * pt.alpha);
    if (pt.ring) {
      ctx.strokeStyle = pt.color;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.radius, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.radius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Floating Persian score popups
  for (const ft of world.floatingTexts) {
    const progress = 1 - ft.life / ft.maxLife;
    const alpha = progress < 0.7 ? 1 : 1 - (progress - 0.7) / 0.3;
    ctx.save();
    ctx.globalAlpha = Math.max(0, alpha);
    ctx.font = `800 ${Math.round(17 * ft.scale)}px Vazirmatn, sans-serif`;
    ctx.textAlign = 'center';
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.85)';
    ctx.strokeText(ft.text, ft.x, ft.y);
    ctx.fillStyle = ft.color;
    ctx.fillText(ft.text, ft.x, ft.y);
    ctx.restore();
  }

  // Subtle red perimeter pulse when any dog is actively chasing or warning
  const hasDogThreat = world.dogs.length > 0;
  if (hasDogThreat) {
    const pulse = 0.08 + Math.abs(Math.sin(world.time * 5)) * 0.1;
    const grad = ctx.createRadialGradient(
      ARENA_W / 2,
      ARENA_H / 2,
      ARENA_H * 0.38,
      ARENA_W / 2,
      ARENA_H / 2,
      ARENA_W * 0.6
    );
    grad.addColorStop(0, 'rgba(220, 38, 38, 0)');
    grad.addColorStop(1, `rgba(220, 38, 38, ${pulse})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, ARENA_W, ARENA_H);
  }

  ctx.restore();
}
