// A reusable noise atlas keeps turbulence out of the per-frame CPU work.
function createScene(canvas) {
  const T = THREE;
  const renderer = new T.WebGLRenderer({canvas, powerPreference:'low-power', antialias:false});
  const scene = new T.Scene(), camera = new T.OrthographicCamera(-1,1,1,-1,0,2);
  camera.position.z=1;
  let seed=417;
  function random(){ seed=(Math.imul(seed,1664525)+1013904223)>>>0; return seed/4294967296 }
  function surface(w,h){
    const c=document.createElement('canvas'); c.width=w;c.height=h;
    return c.getContext('2d');
  }
  function texture(c){
    const tex=new T.CanvasTexture(c.canvas);
    tex.wrapS=tex.wrapT=T.RepeatWrapping;
    return tex;
  }
  const base=surface(512,512), data=base.createImageData(512,512);
  for(let i=0;i<data.data.length;i+=4){
    data.data[i]=data.data[i+1]=data.data[i+2]=random()*255;
    data.data[i+3]=255;
  }
  base.putImageData(data,0,0);
  function clouds(w,h,levels){
    const ctx=surface(w,h);
    ctx.fillRect(0,0,w,h);
    ctx.globalCompositeOperation='lighter';
    for(let j=0;j<levels;j++){
      ctx.globalAlpha=.32*Math.pow(.71,j);
      ctx.drawImage(base.canvas,0,0,w/256*2**j,h/256*2**j,0,0,w,h);
    }
    ctx.globalAlpha=1;
    return ctx;
  }
  const sky=clouds(2048,1024,7);
  for(let i=0;i<7600;i++){
    let x=random()*2048,y=random()*1024,b=random()**5;
    sky.fillStyle='rgba(120,165,255,'+(.13+b*.84)+')';
    sky.beginPath();sky.arc(x,y,.32+b*.74,0,7);sky.fill();
    if(b>.96){
      const g=sky.createRadialGradient(x,y,0,x,y,6);
      g.addColorStop(0,'#7da5ee70');g.addColorStop(.27,'#6288d522');g.addColorStop(1,'#648cee00');
      sky.fillStyle=g;sky.fillRect(x-6,y-6,12,12);
    }
  }
  const uniforms={
    noiseMap:{value:texture(base)},skyMap:{value:texture(sky)},
    view:{value:new T.Vector2()},center:{value:new T.Vector2()},
    radius:{value:1},clockTime:{value:0},pitch:{value:.105},yaw:{value:0},
    gravity:{value:1},warm:{value:new T.Vector3()},cool:{value:new T.Vector3()}
  };
  const common=`
    uniform vec2 view, center;
    uniform float radius,clockTime,pitch,yaw,gravity;
    uniform vec3 warm,cool;
    const float tilt=.205;
    mat2 rotate(float a){return mat2(cos(a),sin(a),-sin(a),cos(a));}
  `;
  const material=new T.ShaderMaterial({
    uniforms,depthTest:false,depthWrite:false,
    vertexShader:'void main(){gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader:common+`
    uniform sampler2D noiseMap,skyMap;
    float noise(vec2 st){return texture2D(noiseMap,st).r;}
    // An anisotropic noise field sheared by differential rotation.
    float gas(float r,float a){
      float theta=a+clockTime*.09+.45*sin(clockTime*.12-r*.8);
      float phi=.19*sin(theta)+.12*cos(theta*2.);
      vec2 st=vec2(phi,r*.044);
      float f=noise(st*vec2(.021,.6));
      st.y+=.002*f+.00035*sin(14.*theta+r*12.);
      st.x+=r*.048+.11*cos(theta);
      return f*.23+.31*noise(st*vec2(.04,2.))+.27*noise(st*vec2(.12,5.))
            +.19*noise(st*vec2(.32,11.));
    }
    vec3 fire(float energy){
      return 1.-exp(-energy*(cool+warm*energy*.28+vec3(.021)*energy*energy));
    }
    void main(){
      vec2 p=rotate(-tilt)*(gl_FragCoord.xy-center)/radius;
      float d=length(p), inv=1./max(d*d,.4);
      float s=abs(sin(pitch)), bend=(1.-s)*(.89+.11*gravity);
      
      // Bend the background and map the far half of the disk into a lensed arch.
      vec2 uv=rotate(tilt)*p*(1.-inv*gravity*.65);
      vec2 skyUV=uv*radius/view.y*vec2(.42,.84)+vec2(.52+yaw*.12,.55+pitch*.18);
      vec3 n=texture2D(skyMap,skyUV).rgb;
      float haze=pow(max(n.r-.30,0.),2.);
      vec3 col=vec3(.011,.014,.024)+haze*vec3(.22,.24,.31)+max(n.b-n.r,0.)*vec3(2.1,2.25,2.55);
      col*=smoothstep(1.,1.25,d);
      float width=max(.023,s);
      float lens=(1.+.17*bend+.12*(gravity-1.)*bend)*(1.-smoothstep(.14,1.,s));
      float glow=0.;
      if(d<8.){
        // Fainter secondary image below the shadow
        float lower=d-1.-.82*width*abs(p.y)/max(d,.1);
        if(p.y<0. && lower>0. && lower<.65){
          glow+=smoothstep(0.,.09,-p.y)*smoothstep(0.,.018,lower)*bend*exp(-lower*13.)*(.25+gas(1.+lower*14.,atan(p.y,p.x)+yaw)*1.5);
        }
        float edge=abs(d-1.);
        glow+=.34*exp(-edge*6.)+.66*exp(-edge*33.)+3.8*exp(-edge*190.);
        glow+=.16*exp(-abs(d-1.27)*2.);
        glow*=smoothstep(.978,1.,d);
        float frontY=-p.y;

        float dust=exp(-abs(frontY-1.9*width)*2.9/(width*3.+.13));
        float flare=exp(-abs(p.x)*.53);
        float vapor=noise(p*.008+vec2(clockTime*.0008,0.))*.5
                   +noise(p*.04+vec2(clockTime*.0014,0.))*.3+noise(p*.13)*.2;
        glow+=dust*bend*flare*(.18+.46*vapor);
        glow+=vapor*vapor*exp(-abs(d-1.3)*3.)*.44*smoothstep(.98,1.08,d);
        float mid=abs(p.x);
        float farSide=smoothstep(-.18,.18,p.y);
        float curve=max(0.,1.-lens*inv);
        vec2 plane=vec2(p.x*(1.-.37*bend*inv*smoothstep(0.,.82,p.y)),
                        p.y/width*(p.y>0.?curve:1.));
        float r=length(plane);
        if(r>1.21 && r<8.){
          float g=gas(r,atan(plane.y,plane.x)+yaw);
          float fading=smoothstep(1.22,1.69,r)*exp(-.71*(r-1.7))*(1.-smoothstep(5.,8.,r));
          float intensity=mix(1.6,1.14,farSide*bend)-.43*p.x/r;
          glow+=fading*intensity*(.18+pow(g,3.35)*13.);
        }
        glow+=exp(-abs(p.y)*11.)*smoothstep(.96,1.45,mid)*flare*.74*bend;
        glow+=.36*bend*exp(-abs(p.y)*4.-.48*abs(p.x))*smoothstep(.92,1.4,d);
        glow*=1.-smoothstep(6.,8.,d);
      }
      col+=fire(glow);
      gl_FragColor=vec4(col,1.);
    }`
  });
  scene.add(new T.Mesh(new T.PlaneGeometry(2,2),material));
  // Each point stores orbital radius, phase and vertical displacement.
  const orbits=new Float32Array(11000*3);
  for(let i=0;i<orbits.length;i+=3){
    const r=1.48+random()**1.45*5.8;
    orbits[i]=r;orbits[i+1]=random()*Math.PI*2;
    orbits[i+2]=(random()-.5)*r*(.025+random()**5*.45);
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.BufferAttribute(orbits,3));
  const particles=new T.Points(geometry,new T.ShaderMaterial({
    uniforms,transparent:true,depthTest:false,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:common+`
    varying float light;
    void main(){
      float r=position.x, a=position.y+clockTime*.302*pow(r,-1.5)+yaw;
      vec3 pos=vec3(r*cos(a),position.z,r*sin(a));
      vec2 xy=vec2(pos.x,pos.y*cos(pitch)-pos.z*sin(pitch));
      float d=length(xy);
      if(pos.z<0.) xy*=1.+.7*gravity/max(1.,d*d);
      vec2 screen=center+rotate(tilt)*xy*radius;
      gl_Position=vec4(screen/view*2.-1.,0.,1.);
      float seed=fract(position.y*51.);
      light=(.16+1.3*pow(seed,5.))*(1.-smoothstep(3.,7.3,r));
      if(pos.z<0.)light*=smoothstep(1.,1.35,d);
      gl_PointSize=clamp((.65+seed*seed*1.85)*radius/145.,1.,4.);
    }`,
    fragmentShader:common+`
    varying float light;
    void main(){
      float f=max(0.,1.-length(gl_PointCoord-.5)*2.);
      gl_FragColor=vec4(warm+vec3(.32),light*f);
    }`
  }));
  particles.frustumCulled=false;scene.add(particles);
  return {renderer,uniforms,draw:()=>renderer.render(scene,camera)};
}


