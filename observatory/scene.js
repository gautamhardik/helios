/* Helios Observatory — the 3D scene.
   One fixed canvas: a procedural Sun, a particle solar wind on a Parker spiral,
   and Earth with a dipole field that compresses when the wind pushes on it.
   Illustrative, not to scale. Built on three.js (MIT). Simplex noise after
   Ian McEwan / Ashima Arts (MIT). */
(function () {
  'use strict';
  const T = window.THREE;

  const NOISE = `
vec3 mod289(vec3 x){return x-floor(x*(1./289.))*289.;}
vec4 mod289(vec4 x){return x-floor(x*(1./289.))*289.;}
vec4 permute(vec4 x){return mod289(((x*34.)+1.)*x);}
vec4 taylorInvSqrt(vec4 r){return 1.79284291400159-.85373472095314*r;}
float snoise(vec3 v){
  const vec2 C=vec2(1./6.,1./3.);const vec4 D=vec4(0.,.5,1.,2.);
  vec3 i=floor(v+dot(v,C.yyy));vec3 x0=v-i+dot(i,C.xxx);
  vec3 g=step(x0.yzx,x0.xyz);vec3 l=1.-g;vec3 i1=min(g.xyz,l.zxy);vec3 i2=max(g.xyz,l.zxy);
  vec3 x1=x0-i1+C.xxx;vec3 x2=x0-i2+C.yyy;vec3 x3=x0-D.yyy;
  i=mod289(i);
  vec4 p=permute(permute(permute(i.z+vec4(0.,i1.z,i2.z,1.))+i.y+vec4(0.,i1.y,i2.y,1.))+i.x+vec4(0.,i1.x,i2.x,1.));
  float n_=.142857142857;vec3 ns=n_*D.wyz-D.xzx;
  vec4 j=p-49.*floor(p*ns.z*ns.z);vec4 x_=floor(j*ns.z);vec4 y_=floor(j-7.*x_);
  vec4 x=x_*ns.x+ns.yyyy;vec4 y=y_*ns.x+ns.yyyy;vec4 h=1.-abs(x)-abs(y);
  vec4 b0=vec4(x.xy,y.xy);vec4 b1=vec4(x.zw,y.zw);
  vec4 s0=floor(b0)*2.+1.;vec4 s1=floor(b1)*2.+1.;vec4 sh=-step(h,vec4(0.));
  vec4 a0=b0.xzyw+s0.xzyw*sh.xxyy;vec4 a1=b1.xzyw+s1.xzyw*sh.zzww;
  vec3 p0=vec3(a0.xy,h.x);vec3 p1=vec3(a0.zw,h.y);vec3 p2=vec3(a1.xy,h.z);vec3 p3=vec3(a1.zw,h.w);
  vec4 norm=taylorInvSqrt(vec4(dot(p0,p0),dot(p1,p1),dot(p2,p2),dot(p3,p3)));
  p0*=norm.x;p1*=norm.y;p2*=norm.z;p3*=norm.w;
  vec4 m=max(.6-vec4(dot(x0,x0),dot(x1,x1),dot(x2,x2),dot(x3,x3)),0.);m=m*m;
  return 42.*dot(m*m,vec4(dot(p0,x0),dot(p1,x1),dot(p2,x2),dot(p3,x3)));
}
float fbm(vec3 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*snoise(p);p=p*2.03+vec3(1.7,9.2,3.1);a*=.5;}return s;}
`;

  const EARTH = new T.Vector3(14, 0, 0);
  const RE = 0.22;
  const UP = new T.Vector3(0, 1, 0);
  const SPIRAL = 0.035;

  // Camera stops, one per chapter. [position, look-at]
  const KEYS = [
    [[-0.6, 0.45, 4.6], [-1.75, 0.08, 0]],
    [[-0.9, 2.1, 6.6], [6.7, -1.8, -1]],
    [[10.6, 6.2, 8.4], [9.6, 0, 0]],
    [[13.2, 0.45, 2.5], [13.56, 0.02, 0]],
    [[5.5, 8.5, 16.5], [7.5, -0.6, 0]],
    [[20.5, 2.6, 6.5], [8.5, 0.2, 0]],
  ];

  const S = {
    ready: false, burst: -100, flash: 0, stage: 0, stageNow: 0, stageVel: 0, veil: 0, t: 0, phase: 0,
    pointer: new T.Vector2(), pointerNow: new T.Vector2(),
    weather: { speed: 0.3, dens: 0.6, south: 0, storm: 0, press: 0.12 },
    now: { speed: 0.3, dens: 0.6, south: 0, storm: 0, press: 0.12 },
  };

  function init(canvas) {
    const reduce = /[?&]still/.test(location.search) || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const small = Math.min(window.innerWidth, window.innerHeight) < 700;
    const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, small ? 1.5 : 2));
    renderer.setClearColor(0x0a0908, 1);
    const scene = new T.Scene();
    const camera = new T.PerspectiveCamera(38, 1, 0.05, 400);
    const look = new T.Vector3();

    /* ---------- stars ---------- */
    const starU = { uPx: { value: renderer.getPixelRatio() }, uTime: { value: 0 } };
    {
      const n = 2400, pos = new Float32Array(n * 3), a = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        const u = Math.random() * 2 - 1, th = Math.random() * Math.PI * 2, r = Math.sqrt(1 - u * u);
        pos.set([r * Math.cos(th) * 120, u * 120, r * Math.sin(th) * 120], i * 3);
        a[i] = Math.pow(Math.random(), 3);
      }
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.BufferAttribute(pos, 3));
      g.setAttribute('aA', new T.BufferAttribute(a, 1));
      scene.add(new T.Points(g, new T.ShaderMaterial({
        uniforms: starU,
        vertexShader: `attribute float aA;varying float vA;uniform float uPx,uTime;void main(){vA=aA*(.72+.28*sin(uTime*(.6+aA*2.4)+aA*90.+position.x));gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_PointSize=(1.+aA*1.6)*uPx;}`,
        fragmentShader: `varying float vA;void main(){float d=length(gl_PointCoord-.5);gl_FragColor=vec4(.93,.9,.84,(.12+.55*vA)*smoothstep(.5,.1,d));}`,
        transparent: true, depthWrite: false,
      })));
    }

    /* ---------- sun ---------- */
    const sunU = { uTime: { value: 0 }, uGain: { value: 1 } };
    const sun = new T.Mesh(new T.SphereGeometry(1, 96, 96), new T.ShaderMaterial({
      uniforms: sunU,
      vertexShader: `varying vec3 vP;varying vec3 vN;void main(){vP=position;vN=normalize(normalMatrix*normal);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: NOISE + `
uniform float uTime,uGain;varying vec3 vP;varying vec3 vN;
void main(){
  vec3 p=normalize(vP);float t=uTime*.035;
  float w=fbm(p*1.7+vec3(t,0.,-t));
  float n=fbm(p*3.0+w*1.1+vec3(0.,t*1.6,0.));
  float gran=snoise(p*30.+w*4.+vec3(t*6.))*.5+.5;
  float fine=snoise(p*64.+vec3(-t*9.,t*5.,0.))*.5+.5;
  float fil=pow(1.-abs(snoise(p*5.2+w*1.2+vec3(-t*2.,t,0.))),7.);
  float spot=smoothstep(.58,.8,snoise(p*2.4+vec3(9.,t*.5,3.)))*smoothstep(.9,.35,abs(p.y));
  float h=.5+.26*n+.13*(gran-.5)+.06*(fine-.5)+.3*fil-.42*spot;
  float mu=clamp(vN.z,0.,1.);
  vec3 c=mix(vec3(.3,.055,.012),vec3(.86,.33,.07),smoothstep(.08,.46,h));
  c=mix(c,vec3(1.,.66,.28),smoothstep(.44,.72,h));
  c=mix(c,vec3(1.,.93,.8),smoothstep(.74,1.,h));
  c*=mix(.42,1.,pow(mu,.55));
  c+=vec3(1.,.5,.16)*pow(1.-mu,3.)*.5;
  gl_FragColor=vec4(c*uGain,1.);
}`,
    }));
    /* the visitor can turn the Sun and Earth with the mouse; each spins inside its own holder */
    const sunHold = new T.Group(); scene.add(sunHold); sunHold.add(sun);

    const coronaU = { uTime: { value: 0 }, uGain: { value: 1 } };
    const corona = new T.Mesh(new T.PlaneGeometry(11, 11), new T.ShaderMaterial({
      uniforms: coronaU,
      vertexShader: `varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: NOISE + `
uniform float uTime,uGain;varying vec2 vUv;
void main(){
  vec2 q=(vUv-.5)*11.;float r=length(q);float a=atan(q.y,q.x);
  float d=max(r-1.,0.);
  float glow=exp(-d*3.2)*.55+exp(-d*.95)*.16;
  float rays=fbm(vec3(cos(a)*2.6,sin(a)*2.6,r*.55-uTime*.05));
  float fine=snoise(vec3(cos(a)*9.,sin(a)*9.,r*1.4-uTime*.11));
  float st=smoothstep(-.25,.75,rays)*(.75+.25*fine);
  float streak=exp(-d*.62)*st*.34;
  float edge=smoothstep(5.4,3.,r);
  vec3 col=mix(vec3(.9,.36,.1),vec3(1.,.82,.6),exp(-d*2.4));
  float al=(glow+streak)*edge*uGain;
  gl_FragColor=vec4(col*al,al);
}`,
      transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    }));
    scene.add(corona);

    /* ---------- orbit hairline ---------- */
    {
      const pts = [];
      for (let i = 0; i <= 256; i++) { const a = i / 256 * Math.PI * 2; pts.push(new T.Vector3(Math.cos(a) * 14, 0, Math.sin(a) * 14)); }
      scene.add(new T.Line(new T.BufferGeometry().setFromPoints(pts), new T.LineBasicMaterial({ color: 0xece6da, transparent: true, opacity: 0.07 })));
    }

    /* ---------- solar wind ---------- */
    const COUNT = small ? 9000 : 22000;
    const windU = {
      uBurst: { value: -100 }, uPhase: { value: 0 }, uDens: { value: 0.5 }, uSouth: { value: 0 }, uRange: { value: 19 },
      uPx: { value: renderer.getPixelRatio() * 36 }, uSpiral: { value: SPIRAL },
    };
    {
      const dir = new Float32Array(COUNT * 3), seed = new Float32Array(COUNT * 3);
      const ang = -SPIRAL * 14, ax = new T.Vector3(Math.cos(ang), 0, Math.sin(ang));
      const up = new T.Vector3(0, 1, 0), side = new T.Vector3().crossVectors(ax, up).normalize();
      const v = new T.Vector3();
      for (let i = 0; i < COUNT; i++) {
        if (i < COUNT * 0.62) {
          // the stream that reaches Earth
          const sp = Math.pow(Math.random(), 0.7) * 0.2, th = Math.random() * Math.PI * 2;
          v.copy(ax).addScaledVector(side, Math.cos(th) * sp).addScaledVector(up, Math.sin(th) * sp * 0.55).normalize();
        } else {
          // the rest of the wind, flattened toward the ecliptic
          const th = Math.random() * Math.PI * 2, y = (Math.random() * 2 - 1) * 0.42;
          v.set(Math.cos(th), y, Math.sin(th)).normalize();
        }
        dir.set([v.x, v.y, v.z], i * 3);
        seed.set([Math.random(), Math.random(), Math.random()], i * 3);
      }
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.BufferAttribute(new Float32Array(COUNT * 3), 3));
      g.setAttribute('aDir', new T.BufferAttribute(dir, 3));
      g.setAttribute('aSeed', new T.BufferAttribute(seed, 3));
      g.boundingSphere = new T.Sphere(new T.Vector3(), 40);
      scene.add(new T.Points(g, new T.ShaderMaterial({
        uniforms: windU,
        vertexShader: `
attribute vec3 aDir;attribute vec3 aSeed;uniform float uPhase,uDens,uRange,uPx,uSpiral,uBurst;varying float vA;varying float vB;
void main(){
  float life=fract(aSeed.x+uPhase*(.55+.9*aSeed.y));
  float r=1.03+life*uRange;float ang=-r*uSpiral;float c=cos(ang),s=sin(ang);
  vec3 p=vec3(aDir.x*c+aDir.z*s,aDir.y,-aDir.x*s+aDir.z*c)*r;
  p+=(aSeed-.5)*.022*r;
  vec4 mv=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*mv;
  float fade=smoothstep(0.,.05,life)*(1.-smoothstep(.72,1.,life));
  float keep=step(aSeed.z,.25+.75*uDens);
  float bq=(r-uBurst)/.7;vB=exp(-bq*bq);
  vA=fade*keep*(.3+.7*aSeed.y)*(1.+2.6*vB);
  gl_PointSize=min(uPx*(.45+.9*aSeed.z)*(1.+.7*vB)/max(-mv.z,.3),uPx*.3);
}`,
        fragmentShader: `
uniform float uSouth;varying float vA;varying float vB;
void main(){float d=length(gl_PointCoord-.5);float a=smoothstep(.5,0.,d);
  vec3 col=mix(vec3(.95,.86,.72),vec3(.96,.42,.16),max(uSouth,vB*.8));
  gl_FragColor=vec4(col,a*a*vA*.85);}`,
        transparent: true, depthWrite: false, blending: T.AdditiveBlending,
      })));
    }

    /* ---------- earth ---------- */
    const earthGroup = new T.Group(); earthGroup.position.copy(EARTH); scene.add(earthGroup);
    const earthU = { uTime: { value: 0 } };
    const earth = new T.Mesh(new T.SphereGeometry(RE, 64, 64), new T.ShaderMaterial({
      uniforms: earthU,
      vertexShader: `varying vec3 vP;varying vec3 vNw;varying vec3 vW;void main(){vP=position;vNw=normalize(mat3(modelMatrix)*normal);vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
      fragmentShader: NOISE + `
varying vec3 vP;varying vec3 vNw;varying vec3 vW;
void main(){
  vec3 N=normalize(vNw);vec3 V=normalize(cameraPosition-vW);vec3 L=normalize(-vW);
  float n=fbm(normalize(vP)*2.3+vec3(3.1,.4,7.7));
  float land=smoothstep(.03,.11,n);
  float cloud=smoothstep(.12,.55,fbm(normalize(vP)*4.2+vec3(11.,2.,5.)));
  float ice=smoothstep(.8,.93,abs(normalize(vP).y));
  vec3 base=mix(vec3(.035,.085,.15),vec3(.17,.16,.115),land);
  base=mix(base,vec3(.62,.64,.66),max(cloud*.55,ice*.8));
  float d=dot(N,L);float day=smoothstep(-.12,.35,d);
  vec3 c=base*(.035+1.25*day);
  float rim=pow(1.-max(dot(N,V),0.),2.4);
  c+=vec3(.34,.5,.72)*rim*(.1+.7*day);
  gl_FragColor=vec4(c,1.);
}`,
    }));
    // spin about Earth's own tilted axis: turn first (y), then tilt (z)
    earth.rotation.order = 'ZYX'; earth.rotation.z = 0.41;
    const earthHold = new T.Group(); earthGroup.add(earthHold); earthHold.add(earth);
    earthGroup.add(new T.Mesh(new T.SphereGeometry(RE * 1.16, 48, 48), new T.ShaderMaterial({
      vertexShader: `varying vec3 vN;varying vec3 vW;void main(){vN=normalize(mat3(modelMatrix)*normal);vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
      fragmentShader: `varying vec3 vN;varying vec3 vW;void main(){vec3 V=normalize(cameraPosition-vW);float f=pow(clamp(1.-abs(dot(normalize(vN),V)),0.,1.),3.2);float day=smoothstep(-.4,.5,dot(normalize(vN),normalize(-vW)));gl_FragColor=vec4(vec3(.38,.55,.8)*f*(.25+.75*day),f);}`,
      transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.BackSide,
    })));

    /* aurora ovals: they brighten and move equatorward as the storm deepens */
    const auroraU = { uTime: { value: 0 }, uStorm: { value: 0 } };
    const auroraMat = new T.ShaderMaterial({
      uniforms: auroraU,
      vertexShader: `varying vec3 vP;void main(){vP=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: NOISE + `uniform float uTime,uStorm;varying vec3 vP;void main(){float a=atan(vP.y,vP.x);float f=.55+.45*snoise(vec3(cos(a)*3.,sin(a)*3.,uTime*.6));float al=uStorm*f;gl_FragColor=vec4(vec3(.55,.95,.68)*al,al);}`,
      transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    });
    const tilt = new T.Group(); tilt.rotation.z = 0.2; earthGroup.add(tilt);
    const ovals = [1, -1].map(function (sgn) {
      const m = new T.Mesh(new T.TorusGeometry(1, 0.035, 8, 120), auroraMat);
      m.rotation.x = Math.PI / 2; m.userData.sgn = sgn; tilt.add(m); return m;
    });

    /* dipole field lines; the day side is squeezed, the night side drawn out */
    const fieldU = { uCompress: { value: 1 }, uStretch: { value: 1.25 }, uSouth: { value: 0 }, uAlpha: { value: 0.24 } };
    const fieldMat = new T.ShaderMaterial({
      uniforms: fieldU,
      vertexShader: `uniform float uCompress,uStretch;varying float vK;void main(){vec3 p=position;float day=1.-smoothstep(-.05,.05,p.x);float k=mix(uStretch,uCompress,day);float far=smoothstep(.25,1.4,length(p));p.x*=mix(1.,k,far);p.yz*=mix(1.,mix(.92,1.,day),far);vK=far;gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`,
      fragmentShader: `uniform float uSouth,uAlpha;varying float vK;void main(){vec3 col=mix(vec3(.93,.9,.84),vec3(.96,.45,.18),uSouth*.85);gl_FragColor=vec4(col,uAlpha*(1.-.55*vK));}`,
      transparent: true, depthWrite: false,
    });
    [2.0, 2.9, 4.0, 5.4].forEach(function (L, li) {
      const nLon = 8;
      for (let k = 0; k < nLon; k++) {
        const phi = (k + (li % 2) * 0.5) / nLon * Math.PI * 2, pts = [];
        const lam = Math.acos(Math.sqrt(1 / L));
        for (let i = 0; i <= 72; i++) {
          const la = -lam + (2 * lam) * i / 72, r = L * Math.cos(la) * Math.cos(la) * RE;
          pts.push(new T.Vector3(r * Math.cos(la) * Math.cos(phi), r * Math.sin(la), r * Math.cos(la) * Math.sin(phi)));
        }
        tilt.add(new T.Line(new T.BufferGeometry().setFromPoints(pts), fieldMat));
      }
    });

    /* bow shock: a thin shell that only shows edge-on */
    const shockU = { uPress: { value: 0.1 } };
    const prof = []; for (let i = 0; i <= 40; i++) { const rho = i / 40 * 2.1; prof.push(new T.Vector2(rho, rho * rho * 0.42)); }
    const shockGeo = new T.LatheGeometry(prof, 72); shockGeo.rotateZ(-Math.PI / 2);
    const shock = new T.Mesh(shockGeo, new T.ShaderMaterial({
      uniforms: shockU,
      vertexShader: `varying vec3 vN;varying vec3 vW;varying float vX;void main(){vX=position.x;vN=normalize(mat3(modelMatrix)*normal);vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`,
      fragmentShader: `uniform float uPress;varying vec3 vN;varying vec3 vW;varying float vX;void main(){vec3 V=normalize(cameraPosition-vW);float f=pow(1.-abs(dot(normalize(vN),V)),2.2);float fade=1.-smoothstep(.2,1.75,vX);float al=f*fade*(.05+.5*uPress);gl_FragColor=vec4(vec3(.96,.8,.62)*al,al);}`,
      transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide,
    }));
    earthGroup.add(shock);

    /* ---------- frame ---------- */
    const pos = new T.Vector3(), tgt = new T.Vector3(), a = new T.Vector3(), b = new T.Vector3();
    /* Camera path through the stops. The look-at point follows a Catmull-Rom curve, so the
       camera keeps moving through a stop instead of halting at it. The offset from the
       look-at point turns along its own curve while its length changes geometrically,
       so zooming in to Earth (about 4x closer) feels even rather than rushed at the end. */
    const LOOK = KEYS.map(function (k) { return new T.Vector3().fromArray(k[1]); });
    const OFF = KEYS.map(function (k) { return new T.Vector3().fromArray(k[0]).sub(new T.Vector3().fromArray(k[1])); });
    const LEN = OFF.map(function (v) { return v.length(); });
    function cr(arr, i, f, out) {
      const n = arr.length - 1, p0 = arr[Math.max(0, i - 1)], p1 = arr[i], p2 = arr[Math.min(n, i + 1)], p3 = arr[Math.min(n, i + 2)];
      const f2 = f * f, f3 = f2 * f;
      return out.set(0, 0, 0)
        .addScaledVector(p0, -0.5 * f3 + f2 - 0.5 * f)
        .addScaledVector(p1, 1.5 * f3 - 2.5 * f2 + 1)
        .addScaledVector(p2, -1.5 * f3 + 2 * f2 + 0.5 * f)
        .addScaledVector(p3, 0.5 * f3 - 0.5 * f2);
    }
    function rig(stage, outPos, outLook) {
      const s = Math.max(0, Math.min(KEYS.length - 1, stage)), i = Math.min(KEYS.length - 2, Math.floor(s)), f = s - i;
      cr(LOOK, i, f, outLook);
      cr(OFF, i, f, b);
      const len = Math.exp(Math.log(LEN[i]) * (1 - f) + Math.log(LEN[i + 1]) * f);
      outPos.copy(outLook).add(b.setLength(len));
    }

    function resize() {
      const w = window.innerWidth, h = window.innerHeight;
      renderer.setSize(w, h, false);
      camera.aspect = w / h; camera.updateProjectionMatrix();
    }
    window.addEventListener('resize', resize); resize();
    window.addEventListener('pointermove', function (e) {
      if (!grab) S.pointer.set(e.clientX / window.innerWidth * 2 - 1, e.clientY / window.innerHeight * 2 - 1);
    }, { passive: true });

    /* ---------- drag to turn the Sun or Earth (left mouse button) ---------- */
    const BODIES = [{ hold: sunHold, at: new T.Vector3(0, 0, 0), r: 1 }, { hold: earthHold, at: EARTH, r: RE }];
    BODIES.forEach(function (b) { b.vx = 0; b.vy = 0; });
    S.bodies = BODIES;
    const ray = new T.Raycaster(), ndc = new T.Vector2(), camUp = new T.Vector3(), camRight = new T.Vector3(), qx = new T.Quaternion(), qy = new T.Quaternion();
    let grab = null, moved = 0, hoverBody = null, lastX = 0, lastY = 0, lastT = 0;
    const SKIP = 'a,button,input,select,textarea,label,summary,canvas,svg,[role=slider],.plot,.scrub,.nav,.seg';
    function covered(el) {
      // a solid or frosted panel sits over the scene at this point
      for (; el && el !== document.body; el = el.parentElement) {
        const cs = getComputedStyle(el), m = /rgba?\(([^)]+)\)/.exec(cs.backgroundColor);
        const parts = m ? m[1].split(',') : null, alpha = parts ? (parts[3] === undefined ? 1 : +parts[3]) : 0;
        if (alpha > 0.35 || (cs.backdropFilter && cs.backdropFilter !== 'none')) return true;
      }
      return false;
    }
    function pick(e) {
      if (S.veil > 0.5 || !e.target || (e.target.closest && e.target.closest(SKIP)) || covered(e.target)) return null;
      ndc.set(e.clientX / window.innerWidth * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      let best = null, bestD = Infinity;
      BODIES.forEach(function (b) {
        const d = ray.ray.origin.distanceTo(b.at);
        if (ray.ray.distanceToPoint(b.at) < b.r * 1.15 && d < bestD) { best = b; bestD = d; }
      });
      return best;
    }
    function turn(b, dx, dy) {
      camUp.set(0, 1, 0).applyQuaternion(camera.quaternion); camRight.set(1, 0, 0).applyQuaternion(camera.quaternion);
      qx.setFromAxisAngle(camUp, dx); qy.setFromAxisAngle(camRight, dy);
      b.hold.quaternion.premultiply(qx).premultiply(qy);
    }
    window.addEventListener('pointerdown', function (e) {
      if (e.button !== 0 || e.pointerType === 'touch') return;
      const b = pick(e); if (!b) return;
      grab = b; moved = 0; b.vx = b.vy = 0; lastX = e.clientX; lastY = e.clientY; lastT = performance.now();
      document.documentElement.classList.add('turning');
      e.preventDefault();
    });
    window.addEventListener('pointermove', function (e) {
      if (grab) {
        const dx = e.clientX - lastX, dy = e.clientY - lastY, now = performance.now(), k = 0.006;
        moved += Math.abs(dx) + Math.abs(dy);
        turn(grab, dx * k, dy * k);
        const dt = Math.max(now - lastT, 8) / 1000;
        grab.vx = dx * k / dt; grab.vy = dy * k / dt;
        lastX = e.clientX; lastY = e.clientY; lastT = now;
        return;
      }
      if (e.pointerType === 'touch') return;
      const b = pick(e);
      if (b !== hoverBody) { hoverBody = b; document.documentElement.classList.toggle('over-body', !!b); }
    }, { passive: true });
    function release() {
      if (!grab) return;
      if (reduce || performance.now() - lastT > 80) grab.vx = grab.vy = 0;
      // a drag is not a click: keep it from firing the Sun's gust
      if (moved > 4) window.addEventListener('click', function (ev) { ev.stopPropagation(); ev.preventDefault(); }, { capture: true, once: true });
      grab = null; document.documentElement.classList.remove('turning');
    }
    window.addEventListener('pointerup', release); window.addEventListener('pointercancel', release); window.addEventListener('blur', release);

    let last = performance.now();
    function frame(now) {
      requestAnimationFrame(frame);
      const dt = Math.min((now - last) / 1000, 0.05); last = now;
      if (document.hidden || S.veil > 0.985) return;
      S.t += dt;
      // critically damped spring: the camera eases into a move and out of it, never jumps
      const w0 = reduce ? 14 : 3.4;
      S.stageVel += (w0 * w0 * (S.stage - S.stageNow) - 2 * w0 * S.stageVel) * dt;
      S.stageNow += S.stageVel * dt;
      S.pointerNow.lerp(S.pointer, 1 - Math.exp(-dt * 3));
      for (const k in S.now) S.now[k] += (S.weather[k] - S.now[k]) * (1 - Math.exp(-dt * 4));
      const w = S.now;

      rig(S.stageNow, pos, tgt);
      const portrait = camera.aspect < 1 ? (1 - camera.aspect) : 0;
      // on tall screens step back and centre the subject
      a.copy(pos).sub(tgt).multiplyScalar(1 + portrait * 1.35);
      const near = S.stageNow < 0.5 ? 1 : 0;
      tgt.x += portrait * (near ? 1.75 : 0) * (1 - Math.min(1, S.stageNow * 2));
      if (S.stageNow > 2.5 && S.stageNow < 3.5) tgt.x += portrait * 0.48 * (1 - Math.abs(S.stageNow - 3) * 2);
      // later chapters: the camera drifts slowly around the Sun-Earth line so the backdrop stays alive
      const drift = Math.max(0, Math.min(1, S.stageNow - 3.4)) * (reduce ? 0 : 1);
      if (drift) a.applyAxisAngle(UP, drift * (0.28 * Math.sin(S.t * 0.045) + 0.06 * Math.sin(S.t * 0.11)));
      camera.position.copy(tgt).add(a);
      const sway = reduce ? 0 : 1;
      camera.position.x += S.pointerNow.x * 0.16 * sway * (1 + a.length() * 0.03);
      camera.position.y += -S.pointerNow.y * 0.1 * sway;
      look.copy(tgt); camera.lookAt(look);

      sunU.uTime.value = coronaU.uTime.value = starU.uTime.value = S.t;
      if (S.burst > -50) { S.burst += dt * 3.4; if (S.burst > 22) S.burst = -100; }
      S.flash *= Math.exp(-dt * 1.6); windU.uBurst.value = S.burst;
      // slow steady spin; eases up to speed over the first few seconds
      const spinUp = Math.min(1, S.t / 4), spin = spinUp * spinUp * (3 - 2 * spinUp) * (reduce ? 0.3 : 1);
      sun.rotation.y += dt * 0.07 * spin;
      corona.quaternion.copy(camera.quaternion);
      sunU.uGain.value = 1 + w.storm * 0.08 + S.flash * 0.3; coronaU.uGain.value = 1 + S.flash * 0.9;

      S.phase += dt * (0.02 + 0.075 * w.speed) * (reduce ? 0.3 : 1);
      windU.uPhase.value = S.phase; windU.uDens.value = w.dens; windU.uSouth.value = w.south;

      earth.rotation.y += dt * 0.16 * spin;
      BODIES.forEach(function (b) {
        if (b === grab || (!b.vx && !b.vy)) return;
        turn(b, b.vx * dt, b.vy * dt);
        const f = Math.exp(-dt * 2.2); b.vx *= f; b.vy *= f;
        if (Math.abs(b.vx) + Math.abs(b.vy) < 0.002) b.vx = b.vy = 0;
      });
      earthU.uTime.value = S.t; auroraU.uTime.value = S.t;
      auroraU.uStorm.value = Math.min(1, 0.06 + w.storm * 1.5);
      const lat = (70 - 20 * Math.min(1, w.storm)) * Math.PI / 180;
      ovals.forEach(function (m) {
        const r = RE * 1.02 * Math.cos(lat); m.scale.set(r, r, r * (0.4 + w.storm));
        m.position.y = m.userData.sgn * RE * 1.02 * Math.sin(lat);
      });
      const comp = 1 - 0.36 * w.press;
      fieldU.uCompress.value = comp; fieldU.uStretch.value = 1.25 + 0.75 * w.press;
      fieldU.uSouth.value = w.south; fieldU.uAlpha.value = 0.2 + 0.16 * w.storm;
      shock.position.x = -1.62 * comp; shock.scale.setScalar(0.92 + 0.08 * comp);
      shockU.uPress.value = w.press;

      renderer.render(scene, camera);
    }
    requestAnimationFrame(frame);
    S.ready = true;
  }

  window.HeliosScene = {
    init: function (canvas) { try { init(canvas); return true; } catch (e) { console.warn('3D scene unavailable', e); return false; } },
    setStage: function (v) { S.stage = v; },
    burst: function (from) { S.burst = from == null ? 0.9 : from; if (from == null) S.flash = 1; },
    setVeil: function (v) { S.veil = v; },
    setWeather: function (w) { Object.assign(S.weather, w); },
    turned: function () { return (S.bodies || []).map(function (b) { return +(2 * Math.acos(Math.min(1, Math.abs(b.hold.quaternion.w))) * 180 / Math.PI).toFixed(1); }); },
    calm: function () { Object.assign(S.weather, { speed: 0.3, dens: 0.6, south: 0, storm: 0, press: 0.12 }); },
  };
})();
