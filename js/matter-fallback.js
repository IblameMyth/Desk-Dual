/*
 * Local fallback physics engine for Pen Fight.
 * Implements the small Matter.js API surface used by js/physics.js so the game
 * remains playable when third-party CDNs are blocked or offline.
 * MIT-style project code; no external runtime dependencies.
 */
(() => {
  if (window.Matter) return;
  const listeners = new WeakMap();
  const corners = (b) => {
    const c = Math.cos(b.angle), s = Math.sin(b.angle);
    const hx = b.width / 2, hy = b.height / 2;
    return [[-hx,-hy],[hx,-hy],[hx,hy],[-hx,hy]].map(([x,y]) => ({
      x: b.position.x + x*c - y*s,
      y: b.position.y + x*s + y*c
    }));
  };
  const bounds = (b) => {
    const pts = corners(b);
    b.bounds = {
      min: { x: Math.min(...pts.map(p=>p.x)), y: Math.min(...pts.map(p=>p.y)) },
      max: { x: Math.max(...pts.map(p=>p.x)), y: Math.max(...pts.map(p=>p.y)) }
    };
  };
  const axes = (b) => [
    { x: Math.cos(b.angle), y: Math.sin(b.angle) },
    { x: -Math.sin(b.angle), y: Math.cos(b.angle) }
  ];
  const dot = (a,b) => a.x*b.x + a.y*b.y;
  const project = (pts, axis) => {
    const vals = pts.map(p => dot(p,axis));
    return { min: Math.min(...vals), max: Math.max(...vals) };
  };
  const collision = (a,b) => {
    const pa = corners(a), pb = corners(b);
    let depth = Infinity, normal = null;
    for (const axis of [...axes(a), ...axes(b)]) {
      const x = project(pa,axis), y = project(pb,axis);
      const overlap = Math.min(x.max,y.max) - Math.max(x.min,y.min);
      if (overlap <= 0) return null;
      if (overlap < depth) { depth = overlap; normal = axis; }
    }
    const dx = b.position.x-a.position.x, dy = b.position.y-a.position.y;
    if (dx*normal.x + dy*normal.y < 0) normal = {x:-normal.x,y:-normal.y};
    return { depth, normal };
  };
  const Engine = {
    create(options={}) { const e={world:{bodies:[]}, gravity:options.gravity||{x:0,y:0,scale:0}, options}; listeners.set(e,{}); return e; },
    update(engine, delta=1000/60) {
      const ev=listeners.get(engine)||{};
      (ev.beforeUpdate||[]).forEach(fn=>fn());
      const dt=Math.min(delta,50)/16.6666667;
      for (const b of engine.world.bodies) {
        if (b.isStatic) continue;
        b.position.x += b.velocity.x*dt;
        b.position.y += b.velocity.y*dt;
        b.angle += b.angularVelocity*dt;
        b.speed=Math.hypot(b.velocity.x,b.velocity.y);
        b.angularSpeed=Math.abs(b.angularVelocity);
        bounds(b);
      }
      const pairs=[];
      const bodies=engine.world.bodies;
      for(let i=0;i<bodies.length;i++) for(let j=i+1;j<bodies.length;j++) {
        const a=bodies[i], b=bodies[j];
        if(a.isStatic&&b.isStatic) continue;
        if(a.bounds.max.x < b.bounds.min.x || b.bounds.max.x < a.bounds.min.x || a.bounds.max.y < b.bounds.min.y || b.bounds.max.y < a.bounds.min.y) continue;
        const hit=collision(a,b); if(!hit) continue;
        pairs.push({bodyA:a,bodyB:b});
        const mass=(o)=>Math.max(1e-6,o.density*o.width*o.height);
        const ia=a.isStatic?0:1/mass(a), ib=b.isStatic?0:1/mass(b);
        const ja=ia*12/(a.width**2+a.height**2), jb=ib*12/(b.width**2+b.height**2);
        if(!(ia+ib)) continue;
        // contact point: average of the corners that sit inside the other pen
        const inside=(p,o)=>axes(o).every((ax,k)=>Math.abs((p.x-o.position.x)*ax.x+(p.y-o.position.y)*ax.y)<=(k?o.height:o.width)/2+0.5);
        let pts=[...corners(a).filter(p=>inside(p,b)),...corners(b).filter(p=>inside(p,a))];
        if(!pts.length) pts=[a.position,b.position];
        const cx=pts.reduce((t,p)=>t+p.x,0)/pts.length, cy=pts.reduce((t,p)=>t+p.y,0)/pts.length;
        const push=(hit.depth+0.01)/(ia+ib), n=hit.normal;
        a.position.x-=n.x*push*ia; a.position.y-=n.y*push*ia; b.position.x+=n.x*push*ib; b.position.y+=n.y*push*ib;
        const rax=cx-a.position.x, ray=cy-a.position.y, rbx=cx-b.position.x, rby=cy-b.position.y;
        const rel=()=>({x:(b.velocity.x-b.angularVelocity*rby)-(a.velocity.x-a.angularVelocity*ray),
                        y:(b.velocity.y+b.angularVelocity*rbx)-(a.velocity.y+a.angularVelocity*rax)});
        const apply=(dir,j)=>{
          a.velocity.x-=dir.x*j*ia; a.velocity.y-=dir.y*j*ia; b.velocity.x+=dir.x*j*ib; b.velocity.y+=dir.y*j*ib;
          a.angularVelocity-=(rax*dir.y-ray*dir.x)*j*ja; b.angularVelocity+=(rbx*dir.y-rby*dir.x)*j*jb;
        };
        const solve=(dir)=>ia+ib+((rax*dir.y-ray*dir.x)**2)*ja+((rbx*dir.y-rby*dir.x)**2)*jb;
        const vn=dot(rel(),n);
        if(vn<0){
          const j=-(1+Math.min(a.restitution,b.restitution))*vn/solve(n);
          apply(n,j);
          const t={x:-n.y,y:n.x};
          apply(t,Math.max(-0.25*j,Math.min(0.25*j,-dot(rel(),t)/solve(t))));
        }
        bounds(a);bounds(b);
      }
      if(pairs.length) (ev.collisionStart||[]).forEach(fn=>fn({pairs}));
      for(const b of bodies){b.speed=Math.hypot(b.velocity.x,b.velocity.y);b.angularSpeed=Math.abs(b.angularVelocity);bounds(b);}
    }
  };
  const Bodies={rectangle(x,y,width,height,options={}){const b={position:{x,y},velocity:{x:0,y:0},angle:options.angle||0,angularVelocity:0,width,height,isStatic:!!options.isStatic,restitution:options.restitution||0,friction:options.friction||0,frictionAir:options.frictionAir||0,density:options.density||0,label:options.label||'Body',speed:0,angularSpeed:0};bounds(b);return b;}};
  const Body={
    setPosition(b,p){b.position={x:p.x,y:p.y};bounds(b);}, setAngle(b,a){b.angle=a;bounds(b);},
    setVelocity(b,v){b.velocity={x:v.x,y:v.y};b.speed=Math.hypot(v.x,v.y);},
    setAngularVelocity(b,v){b.angularVelocity=v;b.angularSpeed=Math.abs(v);}
  };
  const Composite={add(w,items){for(const b of (Array.isArray(items)?items:[items]))if(!w.bodies.includes(b))w.bodies.push(b);},remove(w,items){for(const b of (Array.isArray(items)?items:[items])){const i=w.bodies.indexOf(b);if(i>=0)w.bodies.splice(i,1);}}};
  const Events={on(obj,name,fn){const e=listeners.get(obj)||{};(e[name]||(e[name]=[])).push(fn);listeners.set(obj,e);}};
  window.Matter={Engine,Bodies,Body,Composite,Events};
  window.dispatchEvent(new CustomEvent('penfight-physics-ready',{detail:{fallback:true}}));
})();
