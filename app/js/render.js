(() => {
  const { track, clamp, mix, rgb } = BSR;
  const { at } = track;
  const SUN = [-.474,.19,.859];
  const MOON = [-.39,.42,.82];
  const DAYLIGHT = [.159,.963,.218];
  const STORM_LIGHT = [.22,.88,-.42];
  const OVERCAST_LIGHT = [.14,.98,-.10];
  const NEAR = .52;
  const FOG_LIMIT = 620;
  const PERFORMANCE_RANGE = 320;
  const MIRROR_FULL = {width:480,height:116,rate:30,range:180};
  const MIRROR_FAST = {width:256,height:62,rate:20,range:118};
  const HAZE = {sunset:[.66,.56,.51], night:[.040,.059,.106], sunny:[.51,.61,.70], storm:[.36,.45,.53],
    overcast:[.47,.54,.59]};
  const eventHaze=event=>HAZE[event?.night?'night':event?.weather]||HAZE.sunset;
  const WORLD_LAYOUT = [[3,0],[3,3],[3,8],[2,6],[1,11]];
  const VEHICLE_LAYOUT = [[3,0],[3,3],[3,6],[1,9],[2,10]];
  // Mouth centres and bore radii measured on the runtime meshes, in metres.
  const EXHAUST_OUTLETS = {
    'harbour-gt':[[-.700,.225,-2.262,.042],[.700,.225,-2.262,.042]],
    'vesper-r':[[0,.330,-2.304,.083]],
    'tomis-rs':[[-.500,.279,-2.023,.037]],
    'logan-2005':[BSR.loganSpec.exhaust]
  };
  const RESOLUTIONS = [540,720,1080,1440,2160];
  const resolutionWidth = height => height * 16 / 9;
  function sidePlanes(matrix,planes) {
    let offset=0;
    for(let axis=0;axis<2;axis++)for(let sign=-1;sign<=1;sign+=2){
      for(let column=0;column<16;column+=4)planes[offset++]=matrix[column+3]+sign*matrix[column+axis];
    }
  }
  function insideSidePlanes(bounds,planes) {
    for(let i=0;i<planes.length;i+=4){
      const x=planes[i], y=planes[i+1], z=planes[i+2];
      const furthest=x*bounds[x>=0?3:0]+y*bounds[y>=0?4:1]+z*bounds[z>=0?5:2];
      if(furthest+planes[i+3]<-.02)return false;
    }
    return true;
  }
  function distanceToBounds(x,z,bounds) {
    const dx=Math.max(0,bounds[0]-x,x-bounds[3]), dz=Math.max(0,bounds[2]-z,z-bounds[5]);
    return dx*dx+dz*dz;
  }
  function vehicleInView(view,eye,camera,height){
    const {car,q,alt}=view;
    const radius=car.traffic?Math.hypot(car.length*.5,car.width*.5,car.height*.5)+.28:3.1;
    const x=q.x-eye[0], y=q.y+alt+(car.height||height)*.5-eye[1], z=q.z-eye[2];
    const {look,right,up,gx,tan}=camera;
    const depth=x*look[0]+y*look[1]+z*look[2];
    // Include the whole car, its shadow, and enough room for a moving tire plume.
    return depth+radius>NEAR &&
      Math.abs(x*right[0]+y*right[1]+z*right[2])<=depth*gx+radius*Math.hypot(1,gx)&&
      Math.abs(x*up[0]+y*up[1]+z*up[2])<=depth*tan+radius*Math.hypot(1,tan);
  }
  const skyCoords = `
    vec2 skyCoords(vec3 ray) {
      return vec2(.5+atan(ray.x,ray.z)*.15915494,.5-asin(clamp(ray.y,-1.0,1.0))*.31830989);
    }
  `;
  const skyLight = `
    ${skyCoords}
    vec3 skyLight(vec3 ray, sampler2D map, vec3 light, float night, float weather) {
      vec3 color=texture2D(map,skyCoords(ray)).rgb;
      float glow=max(0.0,dot(ray,light));
      if(night>.5){
        float horizon=1.0-smoothstep(-.05,.42,ray.y);
        float moon=smoothstep(.9978,.9994,glow);
        return color*vec3(.09,.13,.24)+vec3(.018,.034,.074)*horizon+
          vec3(.14,.20,.32)*pow(glow,68.0)+vec3(.68,.75,.88)*moon;
      }
      if(weather>1.5){
        float shade=dot(color,vec3(.29,.57,.14));
        float horizon=1.0-smoothstep(-.12,.55,ray.y);
        return vec3(.16,.218,.275)+vec3(.23,.24,.25)*shade+vec3(.089,.12,.143)*horizon;
      }
      if(weather>1.25){
        float shade=dot(color,vec3(.29,.57,.14));
        return vec3(.30,.36,.42)+vec3(.31,.33,.33)*shade+
          vec3(.14,.14,.12)*(1.0-smoothstep(-.05,.47,ray.y));
      }
      if(weather>.5){
        float shade=dot(color,vec3(.29,.57,.14));
        float high=smoothstep(-.04,.55,ray.y);
        vec3 blue=shade*vec3(.67,.92,1.30);
        return mix(color,blue,.48*high)+vec3(.14,.11,.07)*pow(glow,29.0);
      }
      color=mix(color*vec3(1.05,1.00,.97),vec3(.76,.60,.51),.21*(1.0-smoothstep(-.06,.22,ray.y)));
      return color+vec3(.12,.059,.012)*pow(glow,18.0);
    }
  `;
  const fastSkyLight = `
    vec3 fastSkyLight(vec3 ray,sampler2D map,vec3 sun,float night,float weather,vec3 haze){
      // Match the distant course at the horizon, retaining clouds overhead.
      float cloud=smoothstep(.17,.37,abs(ray.y));
      if(cloud>0.0)return mix(haze,skyLight(ray,map,sun,night,weather),cloud);
      return haze;
    }
  `;
  const skyVS = `
    attribute vec2 aPosition;
    varying vec2 vScreen;
    void main() {
      vScreen=aPosition;
      gl_Position=vec4(aPosition,1.0,1.0);
    }
  `;
  const skyFS = `
    precision mediump float;
    uniform vec3 uRight,uUp,uLook,uSun;
    uniform vec2 uSize;
    uniform sampler2D uSky;
    uniform float uNight,uWeather;
    uniform vec3 uHaze;
    varying vec2 vScreen;
    ${skyLight}
    ${fastSkyLight}
    void main() {
      vec3 ray=normalize(uLook+uRight*vScreen.x*uSize.x+uUp*vScreen.y*uSize.y);
      #ifdef PERFORMANCE_MODE
      gl_FragColor=vec4(fastSkyLight(ray,uSky,uSun,uNight,uWeather,uHaze),1.0);
      #else
      gl_FragColor=vec4(skyLight(ray,uSky,uSun,uNight,uWeather),1.0);
      #endif
    }
  `;
  const worldVS = `
    attribute vec3 aPosition,aNormal,aColor;
    attribute vec2 aUV;
    attribute float aKind;
    uniform mat4 uMatrix;
    uniform vec3 uEye,uWaterPhase;
    uniform vec2 uGroundOrigin;
    varying vec2 vUV;
    varying vec3 vNormal,vColor;
    varying vec3 vWater;
    varying vec2 vGround;
    varying vec3 vWaterRay;
    varying float vKind;
    #ifdef PERFORMANCE_MODE
    uniform mediump vec3 uSun;
    varying vec2 vLighting;
    #endif
    void main() {
      gl_Position=uMatrix*vec4(aPosition,1.0);
      vNormal=aNormal;
      vUV=aUV;
      vColor=aColor;
      vKind=aKind;
      #ifdef PERFORMANCE_MODE
      // Course faces carry a constant, already normalized normal. Smooth meshes
      // interpolate their diffuse light across faces in Performance Mode.
      vLighting=vec2(max(0.0,dot(aNormal,uSun)),mix(.70,.96,max(0.0,aNormal.y)));
      #endif
      vec2 relative=aPosition.xz-uEye.xz;
      vWater=vec3(0.0);
      if(aKind>.5 && aKind<1.5){
        vec2 waves=relative*.34;
        vWater=vec3(dot(waves,vec2(.51,1.69)),dot(waves,vec2(1.37,3.54)),dot(waves,vec2(-2.10,3.2)))+uWaterPhase;
      }
      vWaterRay=vec3(-relative.x,uEye.y-aPosition.y,-relative.y)*.035;
      // Use whole tile multiples in the fragment shader so re-centering cannot shift a material.
      vGround=relative/24.0+uGroundOrigin;
    }
  `;
  const worldFS = `
    precision mediump float;
    uniform sampler2D uAtlas,uRoad,uSky,uGravel,uTerrain;
    uniform vec3 uSun;
    uniform vec4 uLamp;
    uniform float uEyeHeight,uNight,uWeather,uDrawRange;
    uniform vec3 uWaveTime,uHaze;
    uniform vec2 uPuddleOrigin;
    varying vec2 vUV;
    varying vec3 vNormal,vColor;
    varying vec3 vWater;
    varying vec2 vGround;
    varying vec3 vWaterRay;
    varying float vKind;
    #ifdef PERFORMANCE_MODE
    varying vec2 vLighting;
    #endif
    ${skyLight}
    ${fastSkyLight}
    void main(){
      float distanceXZ=length(vWaterRay.xz)*28.57143;
      float fogEnd=uWeather>1.5?min(430.0,uDrawRange):uDrawRange;
      #ifdef PERFORMANCE_MODE
      // Opaque fogged fragments can use early depth rejection. Match the sky
      // where a large mesh crosses the cutoff instead of discarding fragments.
      if(distanceXZ>=fogEnd){
        gl_FragColor=vec4(fastSkyLight(normalize(-vWaterRay),uSky,uSun,uNight,uWeather,uHaze),1.0);
        return;
      }
      #else
      if(distanceXZ>=fogEnd)discard;
      #endif
      bool water=vKind>.5 && vKind<1.5;
      bool emissive=vKind>6.5 && vKind<8.5;
      vec3 surface=vec3(0.0), color;
      if(water){
        float shore=clamp((1.0-vColor.r)*2.65,0.0,1.0);
        float swell=sin(vWater.x+uWaveTime.x);
        #ifdef PERFORMANCE_MODE
        float ripple=swell*.023*(1.0-smoothstep(28.0,115.0,distanceXZ));
        color=mix(vec3(.095,.25,.32),vec3(.22,.37,.37),shore)+ripple;
        #else
          // Crossed swells perturb the reflective normal. Fade their amplitude with distance.
          float chop=1.0-smoothstep(38.0,170.0,distanceXZ);
          float chopA=cos(vWater.y-uWaveTime.y);
          float chopB=sin(vWater.z+uWaveTime.z);
          vec3 n=normalize(vec3((swell*.058+chopA*.053+chopB*.035)*chop,1.0,(swell*.12+chopA*.09+chopB*.074)*chop));
          vec3 viewWater=normalize(vec3(vWaterRay.x,max(.08,uEyeHeight*.035),vWaterRay.z));
          float grazing=1.0-max(0.0,dot(n,viewWater));
          float reflection=grazing*grazing*grazing;
          float sheen=pow(max(0.0,dot(n,normalize(uSun+viewWater))),37.0)*.62;
          float foam=shore*chop*smoothstep(.59,.96,swell*.75+chopB*.38);
          vec3 deep=mix(vec3(.085,.225,.29),vec3(.16,.33,.31),shore)+chopA*.015*chop;
          color=mix(deep,vec3(.36,.44,.49),reflection*.82)+vec3(.62,.44,.29)*sheen;
          color=mix(color,vec3(.65,.73,.68),foam*.39);
        #endif
      }else{
        if(vKind>10.5){
          float soil=texture2D(uGravel,vGround*4.0).r;
          surface=vColor*(.74+.46*soil);
        }else if(vKind>9.5){
          float sand=texture2D(uTerrain,vGround*4.0).g;
          surface=vColor*(.78+.38*sand);
        }else if(vKind>8.5){
          vec3 vegetation=texture2D(uTerrain,vGround*3.0).rgb;
          #ifndef PERFORMANCE_MODE
          vegetation.b=texture2D(uTerrain,vGround).b;
          #endif
          vec3 grassTint=mix(vec3(.88,.96,.78),vec3(1.08,1.04,.94),vegetation.b);
          float bladeDetail=(vegetation.r-.5)*(1.0-smoothstep(28.0,128.0,distanceXZ));
          surface=vColor*grassTint*(.98+.45*bladeDetail);
        }else if(emissive)surface=vColor;
        else if(vKind>5.5)surface=vColor*(.57+.56*texture2D(uGravel,vGround).r);
        else if(vKind>4.5)surface=mix(texture2D(uRoad,vGround*4.0).rgb,
          texture2D(uGravel,vGround*3.0).rgb,vUV.x)*vColor;
        else if(vKind>3.5)surface=texture2D(uGravel,vGround*3.0).rgb*vColor;
        else if(vKind>2.5)surface=texture2D(uRoad,vGround*5.0).rgb*vColor;
        else surface=texture2D(uAtlas,vUV).rgb*vColor;
        #ifdef PERFORMANCE_MODE
        float sun=vLighting.x, ambient=vLighting.y;
        #else
        vec3 normal=normalize(vNormal);
        float sun=max(0.0,dot(normal,uSun));
        float ambient=mix(.70,.96,max(0.0,normal.y));
        #endif
        vec3 sunTint=uWeather>.5?vec3(.51,.48,.39):vec3(.51,.32,.19);
        color=surface*(vec3(.96,.99,1.08)*ambient+sunTint*sun);
        if(vKind>1.5&&vKind<2.5)color=surface*.99+vec3(.024,.022,.022);
      }
      if(uNight>.5){
        color*=vec3(.30,.39,.57);
        if(!water){
          vec2 beam=-vWaterRay.xz-uLamp.xy;
          float ahead=dot(beam,uLamp.zw);
          float across=abs(beam.x*uLamp.w-beam.y*uLamp.z);
          float spread=.10+max(ahead,0.0)*.35;
          float light=smoothstep(0.0,.11,ahead)*(1.0-smoothstep(.25,3.8,ahead))*
            (1.0-smoothstep(spread*.36,spread,across));
          color+=surface*vec3(1.12,1.05,.89)*light;
          if(vKind>2.5&&!emissive)color+=surface*vec3(1.01,.70,.34)*vUV.y;
          if(emissive)color=vKind>7.5?surface*.93:vec3(1.0,.83,.49);
        }
        if(vKind>1.5&&vKind<2.5)color+=surface*.48;
      }
      if(uWeather>1.5){
        color*=vec3(.68,.77,.88);
        bool road=vKind>2.5 && vKind<3.5;
        bool paint=vKind<.5 && vUV.x>.50 && vUV.x<.75 && vUV.y>.25 && vUV.y<.5;
        if(road){
          #ifdef PERFORMANCE_MODE
          vec3 n=vNormal;
          #else
          vec3 n=normalize(vNormal);
          #endif
          vec3 v=normalize(vWaterRay);
          float facing=clamp(dot(n,v),0.0,1.0);
          float field=texture2D(uGravel,vGround*.65+uPuddleOrigin).r;
          float puddle=smoothstep(.35,.57,field);
          #ifdef PERFORMANCE_MODE
          vec3 reflected=mix(vec3(.32,.40,.48),vec3(.049,.073,.12),uNight);
          #else
          vec3 reflected=skyLight(reflect(-v,n),uSky,uSun,uNight,uWeather);
          #endif
          float grazing=1.0-facing;
          float gloss=(.11+puddle*.28)*grazing*grazing*grazing;
          color=mix(color*(.82-.14*puddle),reflected,gloss);
        }else if(paint)color*=1.11;
        else if(emissive)color=vKind>7.5?surface*.82:vec3(.73,.65,.49);
      }
      float fog=uWeather>1.5?smoothstep(54.0,fogEnd,distanceXZ):
        smoothstep(min(108.0,uDrawRange*.45),uDrawRange,distanceXZ);
      #ifdef PERFORMANCE_MODE
      color=mix(color,uHaze,fog);
      #else
      if(fog>.001)color=mix(color,skyLight(normalize(-vWaterRay),uSky,uSun,uNight,uWeather),fog);
      #endif
      gl_FragColor=vec4(color,1.0);
    }
  `;
  const carVS = `
    attribute vec3 aPosition,aNormal,aColor;
    attribute vec2 aAxle;
    attribute float aKind;
    uniform mat4 uMatrix,uModel;
    uniform vec3 uEye;
    uniform vec2 uWheel;
    varying vec3 vNormal,vView,vColor,vLocal;
    varying float vKind,vDepth;
    void main(){
      vec3 point=aPosition, normal=aNormal;
      // Rotate the tire and rim around their axle while leaving suspension and bodywork fixed.
      if((aKind>2.5&&aKind<3.5)||aKind>6.5){
        mat2 turn=mat2(uWheel.x,uWheel.y,-uWheel.y,uWheel.x);
        point.yz=turn*(point.yz-aAxle)+aAxle;
        normal.yz=turn*normal.yz;
      }
      vec4 world=uModel*vec4(point,1.0);
      gl_Position=uMatrix*vec4(point,1.0);
      vDepth=gl_Position.w;
      vNormal=mat3(uModel)*normal;
      vView=uEye-world.xyz;
      vColor=aColor;
      vKind=aKind;
      vLocal=aPosition;
    }
  `;
  const carFS = `
    precision mediump float;
    uniform vec3 uSun,uPaint,uHaze;
    uniform float uBrake,uLivery,uNight,uVisibility,uWeather;
    uniform sampler2D uSky;
    varying vec3 vNormal,vView,vColor,vLocal;
    varying float vKind,vDepth;
    ${skyLight}
    float numberBar(vec2 p,vec2 origin,vec2 halfSize){
      vec2 edge=abs(p-origin)-halfSize;
      return 1.0-smoothstep(-.012,.012,max(edge.x,edge.y));
    }
    float doorNumber(vec2 p){
      float top=numberBar(p,vec2(0.,.275),vec2(.143,.039));
      float middle=numberBar(p,vec2(0.,0.),vec2(.143,.037));
      float bottom=numberBar(p,vec2(0.,-.275),vec2(.143,.039));
      float rightUp=numberBar(p,vec2(.129,.145),vec2(.041,.122));
      float rightDown=numberBar(p,vec2(.129,-.145),vec2(.041,.122));
      float leftUp=numberBar(p,vec2(-.129,.145),vec2(.041,.122));
      float leftDown=numberBar(p,vec2(-.129,-.145),vec2(.041,.122));
      if(uLivery<.5)return max(top,max(rightUp,rightDown));
      if(uLivery<1.5)return max(max(top,bottom),max(middle,max(rightUp,leftDown)));
      if(uLivery<2.5)return max(middle,max(leftUp,max(rightUp,rightDown)));
      return max(max(max(top,middle),bottom),max(max(leftUp,leftDown),max(rightUp,rightDown)));
    }
    void main(){
      vec3 n=normalize(vNormal), v=normalize(vView);
      float sun=max(0.0,dot(n,uSun)), up=max(0.0,n.y);
      vec3 ambient=vec3(.58,.65,.74)+up*.27;
      vec3 diffuse=ambient+vec3(.61,.45,.26)*sun;
      vec3 color=vColor*diffuse;
      if(vKind>.5 && vKind<2.5){
        vec3 r=reflect(-v,n);
        #ifdef PERFORMANCE_MODE
        // A sky gradient keeps the paint and glass reflective without a panoramic lookup.
        vec3 env=mix(uHaze,vec3(.39,.50,.65),clamp(r.y,0.0,1.0)*.62);
        if(r.y<0.0)env=mix(vec3(.16,.18,.22),uHaze,.16);
        #else
        vec3 env=skyLight(vec3(r.x,abs(r.y),r.z),uSky,uSun,uNight,uWeather);
        if(r.y<0.0) env=mix(vec3(.16,.18,.22),env,.16);
        #endif
        float fresnel=1.0-max(0.0,dot(n,v));
        float f=.18+.54*fresnel*fresnel*fresnel;
        float glint=max(0.0,dot(n,normalize(uSun+v)));
        float shine=pow(glint,43.0);
        if(vKind<1.5){
          float shading=clamp(dot(vColor,vec3(.34,.48,.18))*2.2,.72,1.12);
          vec3 paint=uPaint;
          float center=abs(vLocal.x);
          if(uLivery>=0.0 && uLivery<.5 && n.y>.24 && vLocal.y>.63){
            float stripes=1.0-smoothstep(.032,.038,abs(center-.071));
            paint=mix(paint,vec3(.91,.89,.82),stripes*.9);
          }
          if(uLivery>1.5 && uLivery<2.5 && abs(center-.33)<.062 && vLocal.y>.80)paint=vec3(.07,.16,.17);
          if(uLivery>=0.0 && center>.90 && abs(vLocal.z+.10)<.33 && vLocal.y>.344 && vLocal.y<.615){
            vec2 plate=vec2((vLocal.z+.10)*sign(vLocal.x)/.54,(vLocal.y-.48)/.25);
            float corner=abs(plate.x)+abs(plate.y);
            float edge=max(max(abs(plate.x),abs(plate.y))-.5,corner-.91);
            float mask=1.0-smoothstep(-.009,.009,edge);
            float number=doorNumber(plate);
            paint=mix(paint,mix(vec3(.92,.89,.82),vec3(.067,.093,.11),number),mask);
          }
          float lowBody=mix(.74,1.0,smoothstep(.20,.64,vLocal.y));
          color=paint*shading*diffuse*lowBody*(1.0-f*.64)+env*f*.47+vec3(1.,.85,.70)*(shine*.62+pow(glint,9.)*.08);
        }else{
          // Cool graphite glass stays distinct from the body in every paint.
          float reflectance=.19+f*.43;
          vec3 reflected=mix(env,vec3(dot(env,vec3(.28,.50,.22))),.31);
          color=mix(vec3(.060,.088,.117),reflected,reflectance)+vec3(.68,.76,.85)*shine*.19;
        }
      }else if(vKind>2.5&&vKind<3.5){
        color=mix(vec3(.062,.065,.074),color,.44)+(up*.035);
      }else if(vKind>3.5&&vKind<4.5){
        float spec=pow(max(0.0,dot(n,normalize(uSun+v))),32.0);
        float rim=pow(1.0-clamp(dot(n,v),0.0,1.0),4.0);
        color=color*.48+vec3(.51,.56,.62)*(spec*.46+rim*.30);
      }else if(vKind>6.5){
        float spec=pow(max(0.0,dot(n,normalize(uSun+v))),23.0);
        color=color*.78+vec3(.60,.54,.43)*spec;
      }else if(vKind>5.5){
        float lens=clamp(vColor.r,.42,.90);
        float edge=1.0-max(0.0,dot(n,v));
        color=vec3(.60,.065,.044)*(.74+.29*lens-.18*edge);
        color+=vec3(.11,.016,.009)*uNight+vec3(.34,.080,.045)*uBrake;
      }else if(vKind>4.5){
        // The lens reads as frosted silver in daylight and cool white at night.
        float lens=clamp(dot(vColor,vec3(.28,.50,.22)),.42,.97);
        float facing=max(0.0,dot(n,v));
        vec3 silver=vec3(.59,.68,.75)*(.74+.20*lens+.13*facing);
        color=mix(silver,vec3(.88,.94,1.0),max(uNight,uWeather>1.5?.22:0.0));
      }
      if(vKind<4.5){
        if(uNight>.5)color*=vec3(.45,.55,.72);
        if(uWeather>1.5)color*=vec3(.77,.85,.96);
      }
      vec3 haze=mix(vec3(.67,.61,.59),vec3(.067,.10,.18),uNight);
      if(uWeather>1.5)haze=mix(vec3(.32,.40,.48),vec3(.049,.073,.12),uNight);
      gl_FragColor=vec4(mix(color,haze,smoothstep(80.0,460.0,vDepth)),uVisibility);
    }
  `;
  const simpleVS = `
    attribute vec3 aPosition;
    attribute vec4 aColor;
    uniform mat4 uMatrix;
    varying vec4 vColor;
    void main(){
      gl_Position=uMatrix*vec4(aPosition,1.0);
      vColor=aColor;
    }
  `;
  const simpleFS = `
    precision mediump float;
    varying vec4 vColor;
    void main(){gl_FragColor=vColor;}
  `;
  const studioFS = `
    precision mediump float;
    varying vec2 vScreen;
    void main() {
      vec2 p=vScreen-vec2(.31,-.15);
      float pool=exp(-dot(p*vec2(1.45,2.1),p*vec2(1.45,2.1)));
      float floorShade=1.0-smoothstep(-.57,.19,vScreen.y);
      vec3 color=mix(vec3(.086,.119,.155),vec3(.132,.157,.186),floorShade);
      color+=vec3(.28,.28,.26)*pool;
      gl_FragColor=vec4(color,1.0);
    }
  `;
  const mirrorFS = `
    precision mediump float;
    varying vec2 vScreen;
    uniform sampler2D uScene;
    uniform vec2 uTexel;
    uniform float uReduced;
    void main() {
      vec2 uv=vScreen*.5+.5;
      float inset=mix(.08,.04,smoothstep(0.0,.14,uv.y))*(1.0-uv.y);
      float edge=min(min(uv.x-inset,1.0-uv.x-inset),min(uv.y,1.0-uv.y)*.45);
      float coverage=smoothstep(0.0,.004,edge);
      float inner=smoothstep(.004,.012,edge);
      vec3 center=texture2D(uScene,uv).rgb;
      if(uReduced<.5){
        vec3 horizontal=texture2D(uScene,uv+vec2(uTexel.x,0.0)).rgb+
          texture2D(uScene,uv-vec2(uTexel.x,0.0)).rgb;
        vec3 vertical=texture2D(uScene,uv+vec2(0.0,uTexel.y)).rgb+
          texture2D(uScene,uv-vec2(0.0,uTexel.y)).rgb;
        center=mix(center,(horizontal+vertical)*.25,.20);
      }
      vec3 image=center*vec3(.94,.97,.99);
      vec3 trim=mix(vec3(.07,.09,.13),vec3(.27,.34,.42),uv.y);
      gl_FragColor=vec4(mix(trim,image,inner),coverage);
    }
  `;
  const postFS = `
    #ifdef GL_FRAGMENT_PRECISION_HIGH
    precision highp float;
    #else
    precision mediump float;
    #endif
    uniform sampler2D uScene;
    uniform vec2 uTexel,uFocus;
    uniform vec4 uVehicle;
    uniform float uAA,uBlur;
    float luma(vec3 c){return dot(c,vec3(.299,.587,.114));}
    float clearOfVehicle(vec2 uv){
      vec2 margin=max(vec2(0.),max(uVehicle.xy-uv,uv-uVehicle.zw));
      return smoothstep(.0001,.004,dot(margin,margin));
    }
    void main() {
      vec2 uv=gl_FragCoord.xy*uTexel;
      vec3 center=texture2D(uScene,uv).rgb;
      if(uAA>.5){
        float nw=luma(texture2D(uScene,uv+vec2(-1.,1.)*uTexel).rgb);
        float ne=luma(texture2D(uScene,uv+vec2(1.,1.)*uTexel).rgb);
        float sw=luma(texture2D(uScene,uv+vec2(-1.,-1.)*uTexel).rgb);
        float se=luma(texture2D(uScene,uv+vec2(1.,-1.)*uTexel).rgb);
        float midpoint=luma(center);
        float low=min(midpoint,min(min(nw,ne),min(sw,se)));
        float high=max(midpoint,max(max(nw,ne),max(sw,se)));
        if(high-low>max(.04,high*.14)){
          vec2 dir=vec2(-((nw+ne)-(sw+se)),(nw+sw)-(ne+se));
          float blend=max((nw+ne+sw+se)*.025,.012);
          dir=clamp(dir/(min(abs(dir.x),abs(dir.y))+blend),-6.0,6.0)*uTexel;
          vec3 a=(texture2D(uScene,uv-dir/6.0).rgb+texture2D(uScene,uv+dir/6.0).rgb)*.5;
          #ifdef PERFORMANCE_MODE
          center=a;
          #else
          vec3 b=a*.5+(texture2D(uScene,uv-dir*.5).rgb+texture2D(uScene,uv+dir*.5).rgb)*.25;
          float value=luma(b);
          center=(value<low||value>high)?a:b;
          #endif
        }
      }
      if(uBlur>.001){
        vec2 ray=uv-uFocus;
        vec2 peripheral=ray*vec2(1.48,1.04);
        float edge=smoothstep(.028,.30,dot(peripheral,peripheral));
        float mask=edge*clearOfVehicle(uv);
        // Keep taps close enough that signs and cranes form a streak instead of separate echoes.
        vec2 travel=ray*mask*uBlur;
        #ifdef PERFORMANCE_MODE
        travel*=min(1.0,.010/max(.0001,length(travel)));
        #else
        travel*=min(1.0,.020/max(.0001,length(travel)));
        #endif
        mask*=clearOfVehicle(uv-travel);
        if(mask>.025){
          #ifdef PERFORMANCE_MODE
          vec3 trail=mix(texture2D(uScene,uv-travel*.33).rgb,texture2D(uScene,uv-travel).rgb,.38);
          #else
          vec3 trail=texture2D(uScene,uv-travel*.24).rgb*.34+
            texture2D(uScene,uv-travel*.49).rgb*.29+
            texture2D(uScene,uv-travel*.74).rgb*.22+
            texture2D(uScene,uv-travel).rgb*.15;
          #endif
          center=mix(center,trail,mask*.60);
        }
      }
      gl_FragColor=vec4(center,1.);
    }
  `;
  function vehicleBounds(matrix,height) {
    // Project the whole car so the filter cannot smear it during a slide or roll.
    let left=1, bottom=1, right=0, top=0;
    const {CAR_HALF_W:w,CAR_HALF_L:l}=track;
    for(const x of [-w,w])for(const y of [0,height])for(const z of [-l,l]){
      const clipW=matrix[3]*x+matrix[7]*y+matrix[11]*z+matrix[15];
      if(clipW<=NEAR)return [0,0,1,1];
      const screenX=.5+.5*(matrix[0]*x+matrix[4]*y+matrix[8]*z+matrix[12])/clipW;
      const screenY=.5+.5*(matrix[1]*x+matrix[5]*y+matrix[9]*z+matrix[13])/clipW;
      left=Math.min(left,screenX);
      bottom=Math.min(bottom,screenY);
      right=Math.max(right,screenX);
      top=Math.max(top,screenY);
    }
    return [left,bottom,right,top];
  }
  function program(gl,vs,fs,attributes,uniforms) {
    let vertex, fragment, p, linked=false;
    const compile=(source,shader)=>{
      if(!shader)throw Error('Could not allocate WebGL shader.');
      gl.shaderSource(shader,source);
      gl.compileShader(shader);
      if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
    };
    try {
      vertex=gl.createShader(gl.VERTEX_SHADER);
      compile(vs,vertex);
      fragment=gl.createShader(gl.FRAGMENT_SHADER);
      compile(fs,fragment);
      p=gl.createProgram();
      if(!p)throw Error('Could not allocate WebGL program.');
      gl.attachShader(p,vertex);
      gl.attachShader(p,fragment);
      attributes.forEach((name,index)=>gl.bindAttribLocation(p,index,'a'+name));
      gl.linkProgram(p);
      if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));
      const result={p,attributes};
      for(const name of uniforms)result[name]=gl.getUniformLocation(p,'u'+name);
      linked=true;
      return result;
    } finally {
      if(vertex)gl.deleteShader(vertex);
      if(fragment)gl.deleteShader(fragment);
      if(p&&!linked)gl.deleteProgram(p);
    }
  }
  function makeTarget(gl,width,height) {
    const color=gl.createTexture(), depth=gl.createRenderbuffer(), framebuffer=gl.createFramebuffer();
    gl.activeTexture(gl.TEXTURE3);
    gl.bindTexture(gl.TEXTURE_2D,color);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,width,height,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.bindRenderbuffer(gl.RENDERBUFFER,depth);
    gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT16,width,height);
    gl.bindFramebuffer(gl.FRAMEBUFFER,framebuffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,color,0);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,depth);
    const complete=gl.checkFramebufferStatus(gl.FRAMEBUFFER)===gl.FRAMEBUFFER_COMPLETE;
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    gl.bindRenderbuffer(gl.RENDERBUFFER,null);
    gl.bindTexture(gl.TEXTURE_2D,null);
    const target={width,height,color,depth,framebuffer};
    if(complete)return target;
    deleteTarget(gl,target);
    return null;
  }
  function deleteTarget(gl,target) {
    if(!target)return;
    gl.deleteFramebuffer(target.framebuffer);
    gl.deleteRenderbuffer(target.depth);
    gl.deleteTexture(target.color);
  }
  function mul(out,a,b) {
    for(let i=0;i<16;i+=4){
      const x=b[i],y=b[i+1],z=b[i+2],w=b[i+3];
      out[i]=a[0]*x+a[4]*y+a[8]*z+a[12]*w;
      out[i+1]=a[1]*x+a[5]*y+a[9]*z+a[13]*w;
      out[i+2]=a[2]*x+a[6]*y+a[10]*z+a[14]*w;
      out[i+3]=a[3]*x+a[7]*y+a[11]*z+a[15]*w;
    }
  }
  function pose(out,x,y,z,yaw,roll,pitch,sx=1,sy=1,sz=1) {
    const c=Math.cos(yaw),s=Math.sin(yaw),a=Math.cos(roll),b=Math.sin(roll),p=Math.cos(pitch),q=Math.sin(pitch);
    out.set([ (c*a-s*q*b)*sx,p*b*sx,(-s*a-c*q*b)*sx,0,
      (-c*b-s*q*a)*sy,p*a*sy,(s*b-c*q*a)*sy,0,
      s*p*sz,q*sz,c*p*sz,0,x,y,z,1]);
  }
  function texture(gl,source,slot,{repeatX=false,repeatY=false,mipmaps=true}={}) {
    const map=gl.createTexture();
    gl.activeTexture(gl.TEXTURE0+slot);
    gl.bindTexture(gl.TEXTURE_2D,map);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,source);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,repeatX?gl.REPEAT:gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,repeatY?gl.REPEAT:gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,mipmaps?gl.LINEAR_MIPMAP_LINEAR:gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    if(mipmaps)gl.generateMipmap(gl.TEXTURE_2D);
    return map;
  }
  function surfaceTile(gravel,terrain=false) {
    const canvas=document.createElement('canvas'), size=256;
    canvas.width=canvas.height=size;
    const context=canvas.getContext('2d'), pixels=context.createImageData(size,size);
    let seed=terrain?488617:gravel?375912:193726;
    function random() {
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;
      return seed/4294967296;
    }
    // Periodic grids keep the texture and its filtered mip levels continuous at tile edges.
    const grid = n => Float32Array.from({length:n*n},()=>random()-.5);
    const broad=grid(5), fine=grid(23), grass=terrain?grid(11):null;
    function noise(values,n,x,y) {
      const u=x*n/size, v=y*n/size;
      const i=Math.floor(u), j=Math.floor(v), ii=(i+1)%n, jj=(j+1)%n;
      const s=BSR.smooth(u-i), t=BSR.smooth(v-j);
      return mix(mix(values[j*n+i],values[j*n+ii],s),mix(values[jj*n+i],values[jj*n+ii],s),t);
    }
    const [red,green,blue]=gravel?[135,114,87]:[88,88,87];
    for(let i=0;i<size*size;i++){
      const x=i%size, y=Math.floor(i/size), grit=random();
      const p=i*4;
      if(terrain){
        const patches=noise(broad,5,x,y), grains=noise(fine,23,x,y);
        const tufts=noise(grass,11,x,y);
        // Two independent repeating materials share one texture. The third
        // channel varies the grass color across larger patches.
        const ripple=Math.sin(2*Math.PI*(9*y+3*x)/size+tufts*3.1+patches*2.7);
        pixels.data[p]=127+tufts*140+grains*72+(grit-.5)*53;
        pixels.data[p+1]=130+patches*42+grains*33+ripple*14+(grit-.5)*52;
        pixels.data[p+2]=128+patches*189+tufts*52;
        pixels.data[p+3]=255;
        continue;
      }
      const weathering=noise(broad,5,x,y)*(gravel?16:9)+noise(fine,23,x,y)*(gravel?29:13);
      const fleck=gravel?(grit<.06?-24:grit>.96?21:0):(grit<.025?-12:grit>.98?9:0);
      const tone=weathering+(grit-.5)*(gravel?39:21)+fleck;
      pixels.data[p]=red+tone;
      pixels.data[p+1]=green+tone;
      pixels.data[p+2]=blue+tone;
      pixels.data[p+3]=255;
    }
    if(terrain){
      // Short clusters break up the grass at road level. Wrap strokes before
      // building mipmaps so there is no seam where the tile repeats.
      for(let i=0;i<2300;i++){
        const x=Math.floor(random()*size), y=Math.floor(random()*size);
        const length=2+Math.floor(random()*5), bend=random()*1.8-1;
        const contrast=random()>.36?51:-47;
        for(let j=0;j<length;j++){
          const bladeX=(x+Math.round(bend*j)+size)%size, bladeY=(y+j)%size;
          pixels.data[(bladeY*size+bladeX)*4]+=contrast*(1-j/length*.68);
        }
      }
    }
    context.putImageData(pixels,0,0);
    return canvas;
  }
  async function loadImages() {
    const names=['asphalt','concrete','facade','metal','sky','sunny'];
    if (!BSR.textures) throw new Error('Missing local texture bundle (js/textures.js).');
    const images = await Promise.all(names.map(name=>new Promise((resolve,reject)=>{
      const source=BSR.textures[name];
      if (!source) {
        reject(new Error('Missing local texture: '+name+'.jpg'));
        return;
      }
      const image=new Image();
      image.onload=()=>resolve([name,image]);
      image.onerror=()=>reject(new Error('Could not decode local texture: '+name+'.jpg'));
      image.src=source;
    })));
    return Object.fromEntries(images);
  }
  function disc() {
    const data=[];
    for(let i=0;i<16;i++){
      const rim=(a,r)=>[Math.cos(a)*r,.015,Math.sin(a)*r];
      const a=i*Math.PI/8,b=(i+1)*Math.PI/8;
      const p=rim(a,.66),q=rim(b,.66),u=rim(a,1),v=rim(b,1);
      for(const [vertex,alpha] of [[[0,.015,0],.68],[p,.51],[q,.51],[p,.51],[u,0],[v,0],[p,.51],[v,0],[q,.51]]){
        data.push(...vertex,.040,.026,.050,alpha);
      }
    }
    return new Float32Array(data);
  }
  function raceCoupe() {
    const parts=BSR.courseArt.raceCoupe.map(([kind,asset])=>({kind,...BSR.decodeAsset(asset)}));
    const vertices=new Float32Array(parts.reduce((sum,part)=>sum+part.vertices.length/10*12,0));
    const indices=new Uint16Array(parts.reduce((sum,part)=>sum+part.indices.length,0));
    let vertexStart=0,indexStart=0;
    for(const part of parts){
      const base=vertexStart/12;
      for(let i=0;i<part.indices.length;i++)indices[indexStart+i]=base+part.indices[i];
      for(let i=0;i<part.vertices.length;i+=10){
        vertices.set(part.vertices.subarray(i,i+9),vertexStart);
        vertices[vertexStart+9]=part.kind;
        vertices[vertexStart+10]=.322;
        vertices[vertexStart+11]=part.vertices[i+2]>0?1.267:-1.241;
        vertexStart+=12;
      }
      indexStart+=part.indices.length;
    }
    return {vertices,indices};
  }
  function decodeVehicle([packed,triangles]) {
    const bytes=Uint8Array.from(atob(packed),c=>c.charCodeAt(0));
    const view=new DataView(bytes.buffer);
    const vertices=new Float32Array(bytes.length/17*12);
    for(let i=0,j=0;i<bytes.length;i+=17,j+=12){
      for(let k=0;k<3;k++){
        vertices[j+k]=view.getInt16(i+k*2,true)/2048;
        vertices[j+3+k]=view.getInt8(i+6+k)/127;
        vertices[j+6+k]=bytes[i+9+k]/255;
      }
      vertices[j+9]=bytes[i+12];
      vertices[j+10]=view.getInt16(i+13,true)/2048;
      vertices[j+11]=view.getInt16(i+15,true)/2048;
    }
    return {vertices,indices:new Uint16Array(Uint8Array.from(atob(triangles),c=>c.charCodeAt(0)).buffer)};
  }
  function cameraFits(q,obstacles) {
    for(const obj of obstacles){
      if(q.y>=obj.y+obj.height+.25 || q.y<obj.y-.35)continue;
      const x=q.x-obj.x,z=q.z-obj.z;
      if(Math.abs(x*obj.cos-z*obj.sin)<obj.w*.5+.30&&Math.abs(x*obj.sin+z*obj.cos)<obj.l*.5+.30)return false;
    }
    return true;
  }
  function cameraPoint(course,s,d,height) {
    const lane=clamp(d,course.edge(s,-1)+.52,course.edge(s,1)-.52);
    const q=course.at(s,lane);
    q.y=Math.max(height,course.surfaceHeight(s,lane)+1.59);
      if(course.tunnelHeight)q.y=Math.min(q.y,course.tunnelHeight(s,lane)-1.13);
    return q;
  }
  const angleDifference=(to,from)=>Math.atan2(Math.sin(to-from),Math.cos(to-from));
  class Renderer {
    constructor(canvas,resolution,images,performanceMode=false) {
      this.canvas=canvas;
      this.gl=canvas.getContext('webgl',{alpha:false,antialias:false,depth:true,stencil:false,preserveDrawingBuffer:false});
      if(!this.gl)throw Object.assign(new Error('This browser could not start WebGL.'),{code:'WEBGL_UNAVAILABLE'});
      const gl=this.gl;
      this.eye=null; this.fov=1; this.weatherTime=0; this.debug=false;
      this.antialias=false;
      this.motionBlur=false;
      this.target=null;
      this.postTried=false;
      const viewport=gl.getParameter(gl.MAX_VIEWPORT_DIMS);
      this.resolutions=RESOLUTIONS.filter(h=>resolutionWidth(h)<=viewport[0]&&h<=viewport[1]);
      this.view=new Float32Array(16); this.projection=new Float32Array(16);
      this.viewProject=new Float32Array(16); this.model=new Float32Array(16); this.matrix=new Float32Array(16);
      this.visibilityPlanes=new Float32Array(16);
      const fastShader='#define PERFORMANCE_MODE\n';
      const skyUniforms=['Right','Up','Look','Sun','Size','Sky','Night','Weather','Haze'];
      const worldAttributes=['Position','Normal','Color','UV','Kind'];
      const worldUniforms=['Matrix','Eye','Sun','Atlas','Road','Sky','Gravel','Terrain','EyeHeight','Night','Weather','Lamp','DrawRange',
        'WaterPhase','WaveTime','GroundOrigin','PuddleOrigin','Haze'];
      const carAttributes=['Position','Normal','Color','Kind','Axle'];
      const carUniforms=['Matrix','Model','Eye','Sun','Sky','Paint','Brake','Livery','Wheel','Night','Visibility','Weather','Haze'];
      const postUniforms=['Scene','Texel','Focus','Vehicle','AA','Blur'];
      const linked=[];
      const createProgram=(...args)=>{
        const shader=program(gl,...args);
        linked.push(shader.p);
        return shader;
      };
      let smoke;
      try {
        this.sky=createProgram(skyVS,skyFS,['Position'],skyUniforms);
        this.fastSky=createProgram(skyVS,fastShader+skyFS,['Position'],skyUniforms);
        this.studio=createProgram(skyVS,studioFS,['Position'],[]);
        this.mirror=createProgram(skyVS,mirrorFS,['Position'],['Scene','Texel','Reduced']);
        this.world=createProgram(worldVS,worldFS,worldAttributes,worldUniforms);
        this.fastWorld=createProgram(fastShader+worldVS,fastShader+worldFS,worldAttributes,worldUniforms);
        this.car=createProgram(carVS,carFS,carAttributes,carUniforms);
        this.fastCar=createProgram(carVS,fastShader+carFS,carAttributes,carUniforms);
        this.simple=createProgram(simpleVS,simpleFS,['Position','Color'],['Matrix']);
        this.post=createProgram(skyVS,postFS,['Position'],postUniforms);
        this.fastPost=createProgram(skyVS,fastShader+postFS,['Position'],postUniforms);
        smoke=BSR.Effects?.createSmokeProgram(createProgram);
      } catch(error) {
        for(const handle of linked)gl.deleteProgram(handle);
        throw error;
      }
      this.setPerformance(performanceMode);
      this.atlas=texture(gl,BSR.atlas(images),0);
      // The equirectangular longitude wraps within the fragment quad at its seam.
      this.skyMap=texture(gl,images.sky,1,{repeatX:true,mipmaps:false});
      this.sunnySkyMap=texture(gl,images.sunny,1,{repeatX:true,mipmaps:false});
      this.roadMap=texture(gl,surfaceTile(false),2,{repeatX:true,repeatY:true});
      this.gravelMap=texture(gl,surfaceTile(true),4,{repeatX:true,repeatY:true});
      this.terrainMap=texture(gl,surfaceTile(false,true),5,{repeatX:true,repeatY:true});
      for(const world of [this.world,this.fastWorld]){
        gl.useProgram(world.p);
        gl.uniform1i(world.Atlas,0);
        gl.uniform1i(world.Sky,1);
        gl.uniform1i(world.Road,2);
        gl.uniform1i(world.Gravel,4);
        gl.uniform1i(world.Terrain,5);
      }
      for(const sky of [this.sky,this.fastSky]){
        gl.useProgram(sky.p);
        gl.uniform1i(sky.Sky,1);
      }
      gl.useProgram(this.car.p);
      gl.uniform1i(this.car.Sky,1);
      this.skyScreen=this.upload(new Float32Array([-1,-1,3,-1,-1,3]),2);
      this.visibleChunks=[];
      this.chunks=this.uploadCourse(BSR.trackMeshes());
      this.mamaiaChunks=null;
      this.coastChunks=null;
      this.coastCourse=null;
      const coupe=raceCoupe();
      this.vehicles={'harbour-gt':[this.upload(coupe.vertices,12,coupe.indices)]};
      for(const [id,levels] of Object.entries({...BSR.vehicleArt,'logan-2005':BSR.loganArt})){
        this.vehicles[id]=levels.map(level=>{
          const mesh=decodeVehicle(level);
          return this.upload(mesh.vertices,12,mesh.indices);
        });
      }
      this.shadow=this.upload(disc(),7);
      this.overlay=gl.createBuffer();
      this.fx=smoke ? new BSR.Effects(gl,smoke) : null;
      this.count={calls:0,triangles:0};
      this.effectsQuality=true;
      this.visibleCars=[];
      this.carViews=[];
      this.intro=1;
      gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
      this.resize(resolution);
    }
    uploadCourse(meshes) {
      const chunks=[];
      try {
        for (const {mesh,reverseOnly=false,forwardOnly=false} of meshes) {
          const data=new Float32Array(mesh.data);
          const indices=new Uint16Array(mesh.indices.length+mesh.details.length);
          indices.set(mesh.indices);
          indices.set(mesh.details,mesh.indices.length);
          const bounds=[Infinity,Infinity,Infinity,-Infinity,-Infinity,-Infinity];
          const detailBounds=[Infinity,Infinity,Infinity,-Infinity,-Infinity,-Infinity];
          for(let i=0;i<data.length;i+=12) {
            const x=data[i],y=data[i+1],z=data[i+2];
            bounds[0]=Math.min(bounds[0],x);
            bounds[1]=Math.min(bounds[1],y);
            bounds[2]=Math.min(bounds[2],z);
            bounds[3]=Math.max(bounds[3],x);
            bounds[4]=Math.max(bounds[4],y);
            bounds[5]=Math.max(bounds[5],z);
          }
          for(const vertex of mesh.details){
            const x=data[vertex*12],z=data[vertex*12+2];
            detailBounds[0]=Math.min(detailBounds[0],x);
            detailBounds[2]=Math.min(detailBounds[2],z);
            detailBounds[3]=Math.max(detailBounds[3],x);
            detailBounds[5]=Math.max(detailBounds[5],z);
          }
          if(data.length/12>65536)throw new Error('Track mesh exceeds WebGL 1 index range.');
          chunks.push({batch:this.upload(data,12,indices),bounds,detailBounds,baseCount:mesh.indices.length,
            reverseOnly,forwardOnly,nearWorld:false,nearMirror:false});
        }
        return chunks;
      } catch(error) {
        for(const {batch} of chunks){
          this.gl.deleteBuffer(batch.b);
          this.gl.deleteBuffer(batch.indexBuffer);
        }
        throw error;
      }
    }
    courseChunks(course) {
      if(course.id==='mamaia'){
        if(!this.mamaiaChunks)this.mamaiaChunks=this.uploadCourse(BSR.mamaiaMeshes());
        return this.mamaiaChunks;
      }
      const create=BSR.coastMeshes[course.id];
      if(!create)return this.chunks;
      if(this.coastCourse!==course.id){
        const meshes=create();
        for(const {batch} of this.coastChunks||[]){
          this.gl.deleteBuffer(batch.b);
          this.gl.deleteBuffer(batch.indexBuffer);
        }
        this.coastChunks=null;
        this.coastCourse=null;
        this.coastChunks=this.uploadCourse(meshes);
        this.coastCourse=course.id;
      }
      return this.coastChunks;
    }
    setPerformance(enabled) {
      if(enabled===this.performanceMode)return;
      this.performanceMode=enabled;
      this.mirrorSettings=enabled?MIRROR_FAST:MIRROR_FULL;
      const {width,height}=this.mirrorSettings;
      deleteTarget(this.gl,this.mirrorTarget);
      this.mirrorTarget=makeTarget(this.gl,width,height);
      this.mirrorRace=null;
      this.roadLod=new WeakMap();
      this.mirrorLod=new WeakMap();
    }
    resize(height) {
      const gl=this.gl;
      deleteTarget(gl,this.target);
      this.target=null;
      this.postTried=false;
      const candidates=this.resolutions.filter(h=>h<=height).reverse();
      for(const h of candidates.length?candidates:[RESOLUTIONS[0]]){
        const w=resolutionWidth(h);
        if(this.canvas.width!==w)this.canvas.width=w;
        if(this.canvas.height!==h)this.canvas.height=h;
        if(gl.drawingBufferWidth===w&&gl.drawingBufferHeight===h)break;
        // The advertised viewport limit can exceed what the canvas actually allocates.
        // Drop the rejected preset for this context so the next click can cycle past it.
        if(this.resolutions.length>1)this.resolutions=this.resolutions.filter(preset=>preset!==h);
      }
      this.height=gl.drawingBufferHeight;
      gl.viewport(0,0,gl.drawingBufferWidth,this.height);
      this.preparePost();
      return this.height;
    }
    setPost(antialias,motionBlur) {
      this.antialias=antialias;
      this.motionBlur=motionBlur;
      if(!antialias&&!motionBlur){
        deleteTarget(this.gl,this.target);
        this.target=null;
        this.postTried=false;
      }
      this.preparePost();
    }
    preparePost() {
      if(this.target||this.postTried||!(this.antialias||this.motionBlur))return;
      this.postTried=true;
      const gl=this.gl, w=gl.drawingBufferWidth, h=gl.drawingBufferHeight;
      const limit=Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE),gl.getParameter(gl.MAX_RENDERBUFFER_SIZE));
      if(w>0&&h>0&&w<=limit&&h<=limit)this.target=makeTarget(gl,w,h);
    }
    composite(camera,blur) {
      const {gl,target}=this;
      const post=this.performanceMode&&camera?this.fastPost:this.post;
      gl.bindFramebuffer(gl.FRAMEBUFFER,null);
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.BLEND);
      this.use(post);
      gl.activeTexture(gl.TEXTURE3);
      gl.bindTexture(gl.TEXTURE_2D,target.color);
      gl.uniform1i(post.Scene,3);
      gl.uniform2f(post.Texel,1/target.width,1/target.height);
      if(blur>.001){
        gl.uniform2f(post.Focus,.5,clamp(.5-camera.look[1]/(2*camera.tan),.38,.70));
        if(camera.vehicle)gl.uniform4fv(post.Vehicle,camera.vehicle);
        else gl.uniform4f(post.Vehicle,2,2,2,2);
      }
      gl.uniform1f(post.AA,Number(this.antialias));
      gl.uniform1f(post.Blur,blur);
      this.batch(this.skyScreen,[[2,0]],2,gl.TRIANGLES);
      gl.bindTexture(gl.TEXTURE_2D,null);
    }
    reset() {
      this.eye=null;
      this.fov=1;
      this.intro=1;
      this.weatherTime=0;
      this.mirrorRace=null;
      if(this.fx)this.fx.reset();
    }
    upload(data,size,indices) {
      const gl=this.gl,b=gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER,b);
      gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW);
      let indexBuffer;
      if(indices){
        indexBuffer=gl.createBuffer();
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,indexBuffer);
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,indices,gl.STATIC_DRAW);
      }
      return {b,indexBuffer,count:indices?indices.length:data.length/size};
    }
    use(t) {
      const gl=this.gl;
      if(this.activeProgram!==t.p){
        gl.useProgram(t.p);
        this.activeProgram=t.p;
      }
      const count=t.attributes.length;
      if(this.attributeCount===undefined){
        for(let i=0;i<5;i++){
          if(i<count)gl.enableVertexAttribArray(i);
          else gl.disableVertexAttribArray(i);
        }
      }else if(count>this.attributeCount){
        for(let i=this.attributeCount;i<count;i++)gl.enableVertexAttribArray(i);
      }else if(count<this.attributeCount){
        for(let i=count;i<this.attributeCount;i++)gl.disableVertexAttribArray(i);
      }
      this.attributeCount=count;
    }
    batch(b,layout,stride,primitive,first=0,count=b.count) {
      const gl=this.gl;
      gl.bindBuffer(gl.ARRAY_BUFFER,b.b);
      layout.forEach(([size,offset],i)=>gl.vertexAttribPointer(i,size,gl.FLOAT,false,stride*4,offset*4));
      if(b.indexBuffer){
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,b.indexBuffer);
        gl.drawElements(primitive,count,gl.UNSIGNED_SHORT,first*2);
      }else gl.drawArrays(primitive,first,count);
      this.count.calls++;
      if(primitive===gl.TRIANGLES)this.count.triangles+=count/3;
    }
    setCamera(car,alpha,mode,delta,course) {
      const {at}=course;
      const s=mix(car.previousS,car.s,alpha), d=mix(car.previousD,car.d,alpha);
      const alt=mix(car.previousHeight,car.altitude,alpha);
      const title=mode==='title';
      const previous=this.eye;
      const dt=mode==='pause'?0:clamp(delta,0,.08);
      const ease=(from,to,rate)=>from===undefined?to:mix(from,to,1-Math.exp(-dt*rate));
      if(mode==='countdown')this.intro=Math.max(0,(this.intro??1)-dt*.54);
      else if(mode!=='pause')this.intro=0;
      const intro=this.intro||0;
      const velocity=car.speed||0;
      const speed=clamp(velocity/80,0,1);
      const flight=clamp(alt*.34,0,1);
      const reveal=course.id==='tuzla'&&!course.reverse ? BSR.smooth((s-625)/135)*BSR.smooth((1010-s)/140) : 0;
      const thrust=clamp(car.boostThrust||0,0,1.3);
      const impact=clamp(car.impact||0,0,1);
      const wreck=Boolean(car.crashTimer>0);
      const player=at(s,d);
      const slip=mix(car.previousSlip??0,car.slip??0,alpha);
      // Follow travel through a slide while leaving the body free to rotate in frame.
      const travel=clamp(slip-(car.velocitySlip||0),-.76,.76);
      const travelBias=travel*clamp(velocity/24,0,1)*(wreck?.13:car.slide?.77:.66);
      const desiredBoom=player.h+(title?.38:travelBias+intro*.19-reveal*.14);
      const boom=previous?previous.boom+ease(0,angleDifference(desiredBoom,previous.boom),5.7):desiredBoom;
      const distance=ease(previous?.distance,title?8.85:6.14+speed*.58+flight*1.16+thrust*.48+impact*.42+intro,4.8);
      const pathRatio=clamp(1-player.k*d,.72,1.24);
      const station=s-distance*Math.cos(boom-player.h)/pathRatio;
      const road=at(station);
      const xOffset=player.x-Math.sin(boom)*distance-road.x;
      const zOffset=player.z-Math.cos(boom)*distance-road.z;
      const lane=xOffset*Math.cos(road.h)-zOffset*Math.sin(road.h);
      const height=ease(previous?.height,player.y+alt*.89+(title?2.63:2.17-speed*.23)+flight*.58+intro*.24+impact*.12+reveal*.90,9.2);
      let q=cameraPoint(course,station,lane,height);
      const obstacles=course.solidsNear(station,11);
      if(!cameraFits(q,obstacles)){
        for(const shorten of [.22,.42,.65]){
          const next=cameraPoint(course,mix(station,s,shorten),mix(lane,d,shorten),q.y+shorten*.88);
          if(cameraFits(next,obstacles)){q=next;break;}
        }
      }
      const leadRoad=at(s+10+speed*8);
      const lead=ease(previous?.lead,title?-.31:clamp(angleDifference(leadRoad.h,player.h)*.76+travelBias*.13,-.11,.11)-intro*.12,5.8);
      const {x,y,z}=q, dx=player.x-x, dz=player.z-z;
      const h=Math.atan2(dx,dz)+lead;
      this.fov=ease(this.fov,title?1.12:1+speed*.22+thrust*.18,5.4);
      const tan=.47*this.fov, gx=tan*16/9, f=820, n=NEAR;
      // Aim from the actual eye to the coupe, even when a wall shortened the boom.
      const pitchKick=ease(previous?.pitchKick,impact*.014*(car.impactForward||0)+thrust*.009,9);
      const pitch=Math.atan2(player.y+alt+.58-y,Math.hypot(dx,dz))+Math.atan(tan*.38)+pitchKick;
      const steering=clamp(car.steer||0,-1,1);
      const actionRoll=clamp(steering*speed*.018+travelBias*.024+impact*.030*(car.impactSide||0),-.055,.055);
      const roll=ease(previous?.roll,actionRoll,7.5);
      const sin=Math.sin(h),cos=Math.cos(h),sp=Math.sin(pitch),cp=Math.cos(pitch);
      const cr=Math.cos(roll), sr=Math.sin(roll);
      const right=[cos*cr-sin*sp*sr,cp*sr,-sin*cr-cos*sp*sr];
      const up=[-sin*sp*cr-cos*sr,cp*cr,-cos*sp*cr+sin*sr];
      const look=[sin*cp,sp,cos*cp];
      const dotEye=v=>v[0]*x+v[1]*y+v[2]*z;
      this.eye={x,y,z,h,boom,distance,height,lead,roll,pitchKick};
      this.view.set([right[0],up[0],-look[0],0,right[1],up[1],-look[1],0,right[2],up[2],-look[2],0,
        -dotEye(right),-dotEye(up),dotEye(look),1]);
      this.projection.set([1/gx,0,0,0,0,1/tan,0,0,0,0,(f+n)/(n-f),-1,0,0,2*f*n/(n-f),0]);
      mul(this.viewProject,this.projection,this.view);
      return {right,up,look,gx,tan,s};
    }
    debugWorld(cars,station) {
      if(!track.edge)return;
      const gl=this.gl, data=[];
      const line=(a,b,color)=>{data.push(...a,...color,...b,...color);};
      const p=(s,d,y)=>{
        const q=at(s,d);
        return [q.x,q.y+y,q.z];
      };
      for(let s=Math.max(track.START,station-16);s<Math.min(track.END,station+140);s+=3){
        for(const side of [-1,1]){
          line(p(s,side*track.halfAt(s),.038),p(s+3,side*track.halfAt(s+3),.038),[.11,.8,1,.95]);
          if(track.barrier(s,side)) line(p(s,track.edge(s,side),track.wallHeight(s,side)),p(s+3,track.edge(s+3,side),track.wallHeight(s+3,side)),[1,.76,.14,.94]);
        }
        if(s>=track.ramp.start&&s<track.ramp.end){
          const r=track.ramp;
          for(const side of [-1,1]){
            const a=r.center(s)+side*r.halfAt(s),b=r.center(s+3)+side*r.halfAt(s+3);
            line(p(s,a,r.deckAt(s,a)+.09),p(s+3,b,r.deckAt(s+3,b)+.09),[.64,.72,1,1]);
          }
        }
      }
      function box(x,y,z,h,w,l,height,color) {
        const c=Math.cos(h),s=Math.sin(h);
        const corners=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([u,v])=>[x+c*u*w/2+s*v*l/2,y,z-s*u*w/2+c*v*l/2]);
        for(let i=0;i<4;i++){
          const a=corners[i], b=corners[(i+1)%4];
          const top=[a[0],a[1]+height,a[2]];
          line(a,b,color);line(top,[b[0],b[1]+height,b[2]],color);line(a,top,color);
        }
      }
      for(const c of cars)box(c.q.x,c.q.y+c.alt+.12,c.q.z,c.h,track.CAR_HALF_W*2,track.CAR_HALF_L*2,.42,[.47,1,.38,.98]);
      for(const q of track.solidsNear(station+45,94)){
        if(q.type==='wall'||q.type==='barrier')continue;
        box(q.x,q.y+.05,q.z,q.yaw,q.w,q.l,q.height,[1,.44,.28,.84]);
      }
      const simple=this.simple;
      this.use(simple);
      gl.disable(gl.DEPTH_TEST);
      gl.enable(gl.BLEND);
      gl.bindBuffer(gl.ARRAY_BUFFER,this.overlay);
      gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(data),gl.DYNAMIC_DRAW);
      gl.uniformMatrix4fv(simple.Matrix,false,this.viewProject);
      this.batch({b:this.overlay,count:data.length/7},[[3,0],[4,3]],7,gl.LINES);
      gl.disable(gl.BLEND);
    }
    vehicleBatch(id,distance,car,cache){
      const levels=this.vehicles[id] || this.vehicles['harbour-gt'];
      if(levels.length===1)return levels[0];
      const threshold=this.performanceMode?(car?.traffic?29:22):66;
      if(!cache)return levels[Number(distance>threshold)];
      const last=cache.get(car);
      // Separate entry/exit thresholds avoid rapid swapping around one range.
      const band=this.performanceMode?4:7;
      const far=distance>(last===undefined?threshold:last?threshold-band:threshold+band);
      if(last!==far)cache.set(car,far);
      return levels[Number(far)];
    }
    drawVehicle(batch,car,livery,visibility,program=this.car){
      const {gl}=this;
      mul(this.matrix,this.viewProject,this.model);
      gl.uniformMatrix4fv(program.Matrix,false,this.matrix);
      gl.uniformMatrix4fv(program.Model,false,this.model);
      gl.uniform3fv(program.Paint,rgb(car.color));
      gl.uniform1f(program.Brake,car.brake||0);
      gl.uniform1f(program.Livery,livery);
      gl.uniform1f(program.Visibility,visibility);
      const phase=car.wheelPhase||0;
      gl.uniform2f(program.Wheel,Math.cos(phase),Math.sin(phase));
      if(visibility<1)gl.enable(gl.BLEND);
      this.batch(batch,VEHICLE_LAYOUT,12,gl.TRIANGLES);
      if(visibility<1)gl.disable(gl.BLEND);
    }
    selectSky(sunny){
      const {gl}=this;
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D,sunny?this.sunnySkyMap:this.skyMap);
    }
    renderGarage(car) {
      const {gl}=this;
      const aa=!!this.target&&this.antialias;
      if(aa)gl.bindFramebuffer(gl.FRAMEBUFFER,this.target.framebuffer);
      this.count.calls=this.count.triangles=0;
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.BLEND);
      this.use(this.studio);
      this.batch(this.skyScreen,[[2,0]],2,gl.TRIANGLES);

      const eye=[-5.0,2.50,6.45];
      const heading=Math.atan2(-eye[0],-eye[2]);
      const pitch=Math.atan2(.64-eye[1],Math.hypot(eye[0],eye[2]));
      const sin=Math.sin(heading), cos=Math.cos(heading), sp=Math.sin(pitch), cp=Math.cos(pitch);
      const right=[cos,0,-sin], up=[-sin*sp,cp,-cos*sp], look=[sin*cp,sp,cos*cp];
      const dot=v=>v[0]*eye[0]+v[1]*eye[1]+v[2]*eye[2];
      this.view.set([right[0],up[0],-look[0],0,right[1],up[1],-look[1],0,right[2],up[2],-look[2],0,
        -dot(right),-dot(up),dot(look),1]);
      const n=.3,f=44,tan=.352;
      this.projection.set([1/(tan*16/9),0,0,0,0,1/tan,0,0,-.34,-.08,(f+n)/(n-f),-1,0,0,2*f*n/(n-f),0]);
      mul(this.viewProject,this.projection,this.view);

      gl.enable(gl.DEPTH_TEST);
      gl.enable(gl.BLEND);
      gl.depthMask(false);
      this.use(this.simple);
      pose(this.model,0,0,0,0,0,0,1.63,1,2.73);
      mul(this.matrix,this.viewProject,this.model);
      gl.uniformMatrix4fv(this.simple.Matrix,false,this.matrix);
      this.batch(this.shadow,[[3,0],[4,3]],7,gl.TRIANGLES);
      gl.depthMask(true);
      gl.disable(gl.BLEND);

      this.selectSky(true);
      this.use(this.car);
      gl.uniform3fv(this.car.Eye,eye);
      gl.uniform3fv(this.car.Sun,[-.33,.84,.42]);
      gl.uniform1f(this.car.Night,0);
      gl.uniform1f(this.car.Weather,1);
      pose(this.model,0,0,0,0,0,0);
      this.drawVehicle(this.vehicleBatch(car.model?.id,0),car,car.model?.id==='harbour-gt'?0:-1,1);
      if(aa)this.composite(null,0);
    }
    drawBackdrop(race,alpha,camera,eye,light,night,weather,drawRange,rear=false) {
      const {gl}=this, course=race.course||track, {at}=course;
      const world=this.performanceMode?this.fastWorld:this.world;
      const sky=this.performanceMode?this.fastSky:this.sky;
      const haze=this.performanceMode?eventHaze(race.event):null;
      gl.disable(gl.BLEND);
      gl.enable(gl.DEPTH_TEST);
      this.use(world);
      gl.uniformMatrix4fv(world.Matrix,false,this.viewProject);
      gl.uniform3fv(world.Eye,eye);
      gl.uniform3fv(world.Sun,light);
      gl.uniform1f(world.Night,night);
      gl.uniform1f(world.Weather,weather);
      gl.uniform1f(world.DrawRange,drawRange);
      if(haze)gl.uniform3fv(world.Haze,haze);
      else gl.uniform1f(world.EyeHeight,eye[1]);
      const [x,,z]=eye, phaseX=x*.34, phaseZ=z*.34, period=2*Math.PI;
      gl.uniform3f(world.WaterPhase,(phaseX*.51+phaseZ*1.69)%period,
        (phaseX*1.37+phaseZ*3.54)%period,(-phaseX*2.10+phaseZ*3.2)%period);
      const time=this.weatherTime, tileX=Math.floor(x/24), tileZ=Math.floor(z/24);
      gl.uniform3f(world.WaveTime,(time*1.72)%period,(time*2.32)%period,(time*2.18)%period);
      gl.uniform2f(world.GroundOrigin,x/24-tileX,z/24-tileZ);
      if(weather>1.5){
        // Puddles repeat at a different scale, so keep their phase across ground tile boundaries.
        gl.uniform2f(world.PuddleOrigin,(tileX*13%20+20)%20/20,(tileZ*13%20+20)%20/20);
      }
      if(night) {
        const c=race.player;
        const q=at(camera.s,mix(c.previousD,c.d,alpha));
        const heading=q.h+mix(c.previousSlip,c.slip,alpha);
        gl.uniform4f(world.Lamp,(q.x-eye[0])*.035,(q.z-eye[2])*.035,Math.sin(heading),Math.cos(heading));
      }
      sidePlanes(this.viewProject,this.visibilityPlanes);
      const range=weather>1.5?Math.min(430,drawRange):drawRange;
      const detailRange=this.performanceMode?(rear?69:102):(rear?100:205);
      const lod=rear?'nearMirror':'nearWorld';
      const visible=this.visibleChunks;
      visible.length=0;
      const chunks=this.courseChunks(course);
      for(const chunk of chunks){
        const {batch,bounds,detailBounds,baseCount,reverseOnly,forwardOnly}=chunk;
        if((reverseOnly&&!course.reverse)||(forwardOnly&&course.reverse))continue;
        const distance=distanceToBounds(x,z,bounds);
        if(distance>=range*range || !insideSidePlanes(bounds,this.visibilityPlanes))continue;
        if(baseCount<batch.count) {
          const threshold=detailRange+(chunk[lod]?13:-13);
          chunk[lod]=distanceToBounds(x,z,detailBounds)<threshold*threshold;
        }
        if(this.performanceMode){
          chunk.distance=distance;
          visible.push(chunk);
        }else this.batch(batch,WORLD_LAYOUT,12,gl.TRIANGLES,0,chunk[lod]?batch.count:baseCount);
      }
      if(this.performanceMode){
        // Establish near depth first so overlapping terrain and buildings shade fewer pixels.
        visible.sort((a,b)=>a.distance-b.distance);
        for(const {batch,baseCount,[lod]:near} of visible){
          this.batch(batch,WORLD_LAYOUT,12,gl.TRIANGLES,0,near?batch.count:baseCount);
        }
      }
      // Shade only the background pixels left by the opaque course and fog cutoff.
      gl.depthFunc(gl.LEQUAL);
      gl.depthMask(false);
      this.use(sky);
      gl.uniform3fv(sky.Right,camera.right);
      gl.uniform3fv(sky.Up,camera.up);
      gl.uniform3fv(sky.Look,camera.look);
      gl.uniform3fv(sky.Sun,light);
      gl.uniform1f(sky.Night,night);
      gl.uniform1f(sky.Weather,weather);
      if(haze)gl.uniform3fv(sky.Haze,haze);
      gl.uniform2f(sky.Size,camera.gx,camera.tan);
      this.batch(this.skyScreen,[[2,0]],2,gl.TRIANGLES);
      gl.depthMask(true);
      gl.depthFunc(gl.LESS);
    }
    vehicleLights(eye,light,night,weather,haze) {
      const {gl}=this, carProgram=haze?this.fastCar:this.car;
      this.use(carProgram);
      gl.uniform3fv(carProgram.Eye,eye);
      gl.uniform3fv(carProgram.Sun,light);
      gl.uniform1f(carProgram.Night,night);
      gl.uniform1f(carProgram.Weather,weather);
      if(haze)gl.uniform3fv(carProgram.Haze,haze);
      return carProgram;
    }
    vehiclePose(view,course,alpha) {
      const {car,q,h,alt,s,d}=view;
      const compression=clamp(car.landing||0,0,1);
      const halfBase=car.traffic?car.length*.33:2;
      const fore=course.at(s+halfBase,d).y, aft=course.at(s-halfBase,d).y;
      const slope=Math.atan2(fore-aft,halfBase*2)+(car.pitch||0);
      const stunt=car.airborne?mix(car.previousStuntRoll||0,car.stuntRoll||0,alpha):0;
      const height=1-compression*.09;
      const id=car.kind||car.model?.id||['harbour-gt','vesper-r','tomis-rs'][car.id%3];
      const bank=course.curvatureAt&&!car.airborne
        ? clamp(view.roadBank ?? Math.atan2(course.at(s,d+1).y-course.at(s,d-1).y,2),-.28,.28)
        : 0;
      pose(this.model,q.x,q.y+alt+.019-compression*.020,q.z,h,(car.roll||0)+stunt+bank,slope,1,height,1);
      if(car.airborne){
        const pivot=.61;
        this.model[12]-=this.model[4]*pivot;
        this.model[13]+=(height-this.model[5])*pivot;
        this.model[14]-=this.model[6]*pivot;
      }
      return id;
    }
    renderMirror(element,race,alpha,cars,light,night,weather,mode,views) {
      const {gl,mirrorTarget:target,mirror}=this;
      if(!target||!element){
        this.mirrorLayout=null;
        return;
      }
      const {innerWidth,innerHeight}=window;
      let layout=this.mirrorLayout;
      if(!layout||layout.element!==element||layout.innerWidth!==innerWidth||layout.innerHeight!==innerHeight){
        // The HUD and canvas both use viewport-relative dimensions. Measure together
        // when the mirror opens or the viewport changes, outside steady-state draws.
        const rect=element.getBoundingClientRect(), main=this.canvas.getBoundingClientRect();
        if(rect.width<=0||rect.height<=0||main.width<=0||main.height<=0)return;
        layout=this.mirrorLayout={element,innerWidth,innerHeight,rect,
          x:(rect.left-main.left)/main.width,y:(main.bottom-rect.bottom)/main.height,
          w:rect.width/main.width,h:rect.height/main.height};
      }
      // Composite every frame so the sampled mirror view stays visible between updates.
      const refresh=this.mirrorRace!==race || this.mirrorMode!==mode ||
        race.time-this.mirrorTime>=1/this.mirrorSettings.rate-1e-5;
      if(refresh) {
        this.mirrorRace=race;
        this.mirrorMode=mode;
        this.mirrorTime=race.time;
        this.drawMirrorScene(layout.rect,race,alpha,cars,light,night,weather,views);
      }
      const width=gl.drawingBufferWidth, height=gl.drawingBufferHeight;
      gl.viewport(Math.round(layout.x*width),Math.round(layout.y*height),
        Math.max(1,Math.round(layout.w*width)),Math.max(1,Math.round(layout.h*height)));
      gl.disable(gl.DEPTH_TEST);
      gl.enable(gl.BLEND);
      this.use(mirror);
      gl.activeTexture(gl.TEXTURE3);
      gl.bindTexture(gl.TEXTURE_2D,target.color);
      gl.uniform1i(mirror.Scene,3);
      gl.uniform2f(mirror.Texel,1/target.width,1/target.height);
      gl.uniform1f(mirror.Reduced,Number(this.performanceMode));
      this.batch(this.skyScreen,[[2,0]],2,gl.TRIANGLES);
      gl.bindTexture(gl.TEXTURE_2D,null);
      gl.disable(gl.BLEND);
      gl.viewport(0,0,width,height);
    }
    drawMirrorScene(rect,race,alpha,cars,light,night,weather,views) {
      const {gl,mirrorTarget:target}=this;
      const course=race.course||track, player=race.player;
      const s=mix(player.previousS,player.s,alpha),d=mix(player.previousD,player.d,alpha);
      const q=course.at(s,d), yaw=q.h+Math.PI+mix(player.previousSlip,player.slip,alpha)*.23;
      const c=Math.cos(yaw), sn=Math.sin(yaw);
      const pitch=-.105, sp=Math.sin(pitch), cp=Math.cos(pitch);
      // Reflect the horizontal axis so a passing car stays on its race side.
      const right=[-c,0,sn], up=[-sn*sp,cp,-c*sp], look=[sn*cp,sp,c*cp];
      const alt=mix(player.previousHeight,player.altitude,alpha);
      const eye=[q.x+sn*.64,q.y+alt+1.53,q.z+c*.64];
      const dot=v=>v[0]*eye[0]+v[1]*eye[1]+v[2]*eye[2];
      this.view.set([right[0],up[0],-look[0],0,right[1],up[1],-look[1],0,right[2],up[2],-look[2],0,
        -dot(right),-dot(up),dot(look),1]);
      const tan=.235,gx=tan*rect.width/rect.height,n=.28,f=220;
      this.projection.set([1/gx,0,0,0,0,1/tan,0,0,0,0,(f+n)/(n-f),-1,0,0,2*f*n/(n-f),0]);
      mul(this.viewProject,this.projection,this.view);

      gl.bindFramebuffer(gl.FRAMEBUFFER,target.framebuffer);
      gl.viewport(0,0,target.width,target.height);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      const range=this.mirrorSettings.range;
      this.drawBackdrop(race,alpha,{right,up,look,gx,tan,s},eye,light,night,weather,range,true);
      const carProgram=this.vehicleLights(eye,light,night,weather,this.performanceMode?eventHaze(race.event):null);
      for(let i=0;i<views;i++){
        const view=cars[i];
        const car=view.car;
        if(car===player||(!course.lapLength&&(view.s>s+3||view.s<s-range+12)))continue;
        const x=view.q.x-eye[0], z=view.q.z-eye[2];
        const ahead=x*sn+z*c, across=x*right[0]+z*right[2];
        if(ahead<-(car.length||4.5)*.5||Math.abs(across)>Math.max(0,ahead)*gx+3.1)continue;
        const visibility=view.visibility*(1-BSR.smooth((view.gap-range+58)/46));
        if(visibility<=0)continue;
        const id=this.vehiclePose(view,course,alpha);
        const lodDistance=car.traffic?Math.max(0,ahead)*1.75:Math.max(0,ahead)*1.50;
        this.drawVehicle(this.vehicleBatch(id,lodDistance,car,this.mirrorLod),car,id==='harbour-gt'?car.id%4:-1,visibility,carProgram);
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    }
    render(race,alpha,mode,delta,mirrorElement) {
      if(mode==='garage'){ this.renderGarage(race.player); return; }
      // Weather and water animate during the countdown while the race clock is stopped.
      if(mode==='countdown'||mode==='running'||mode==='finishing')
        this.weatherTime+=clamp(delta,0,.08);
      const {gl,simple}=this;
      const course=race.course||track, {at}=course;
      const camera=this.setCamera(race.player,alpha,mode,delta,course);
      const eye=[this.eye.x,this.eye.y,this.eye.z];
      const night=Number(race.event?.night??false);
      const sunny=race.event?.weather==='sunny', storm=race.event?.weather==='storm';
      const windy=race.event?.weather==='overcast';
      const weather=storm?2:windy?1.5:sunny?1:0;
      const light=storm?STORM_LIGHT:windy?OVERCAST_LIGHT:sunny?DAYLIGHT:night?MOON:SUN;
      this.selectSky(sunny);
      const {speed,boostThrust}=race.player;
      const nitro=clamp(boostThrust||0,0,1.3)*clamp(speed/30,0,1);
      const blur=this.motionBlur && (mode==='running'||mode==='finishing')
        ? clamp(BSR.smooth((speed-16)/55)*.105+nitro*.16,0,.24) : 0;
      const useTarget=!!this.target&&(this.antialias||blur>.001);
      if(useTarget)gl.bindFramebuffer(gl.FRAMEBUFFER,this.target.framebuffer);
      this.count.calls=this.count.triangles=0;
      gl.clear(gl.DEPTH_BUFFER_BIT);
      this.drawBackdrop(race,alpha,camera,eye,light,night,weather,this.performanceMode?PERFORMANCE_RANGE:FOG_LIMIT);
      const cars=this.visibleCars;
      cars.length=0;
      let views=0;
      const {player}=race, fadeStart=this.performanceMode?205:240, fadeLength=this.performanceMode?65:92;
      for(const list of [race.cars,race.traffic]){
        for(const car of list){
          const s=mix(car.previousS,car.s,alpha),d=mix(car.previousD,car.d,alpha);
          const circuitPose=course.lapLength ? at(s,d) : null;
          const gap=circuitPose ? Math.hypot(circuitPose.x-eye[0],circuitPose.z-eye[2]) : Math.abs(car.s-player.s);
          const fade=car.eliminated&&car!==player
            ? race.lastCut?.car===car ? 1-clamp((race.time-race.lastCut.time)/.55,0,1) : 0
            : 1;
          const visibility=fade*(1-BSR.smooth((gap-fadeStart)/fadeLength));
          if(visibility<=0)continue;
          const q=circuitPose || at(s,d);
          const view=this.carViews[views] ||= {};
          views++;
          view.car=car;
          view.q=q;
          view.s=s;
          view.d=d;
          view.gap=gap;
          view.visibility=visibility;
          view.h=q.h+mix(car.previousSlip||0,car.slip||0,alpha);
          view.alt=mix(car.previousHeight||0,car.altitude||0,alpha);
          view.roadBank=null;
          view.nozzles=null;
          if(car===player || vehicleInView(view,eye,camera,track.CAR_HEIGHT))cars.push(view);
        }
      }
      for(let i=views;i<this.carViews.length;i++) this.carViews[i].car=null;
      this.use(simple);
      gl.enable(gl.BLEND);
      gl.depthMask(false);
      for(const view of cars){
        const {car,q,h,alt,s,d,visibility}=view;
        if(visibility<.5)continue;
        const rise=car.route&&!car.airborne?alt+.04:.02;
        const halfBase=car.traffic?car.length*.33:1.4;
        const slope=Math.atan2(course.surfaceHeight(s+halfBase,d)-course.surfaceHeight(s-halfBase,d),halfBase*2);
        const roadsideBank=course.curvatureAt ? Math.atan2(at(s,d+1).y-at(s,d-1).y,2) : 0;
        view.roadBank=roadsideBank;
        const bank=roadsideBank+(car.route&&!car.airborne
          ? (course.rampAt?.(s) ?? course.ramp).bank?.(s,d) ?? 0 : 0);
        pose(this.model,q.x,q.y+rise,q.z,h,bank,slope,(car.width ? .64*car.width : 1.34)+alt*.11,1,
          (car.length ? .59*car.length : 2.60)+alt*.11);
        mul(this.matrix,this.viewProject,this.model);
        gl.uniformMatrix4fv(simple.Matrix,false,this.matrix);
        this.batch(this.shadow,[[3,0],[4,3]],7,gl.TRIANGLES);
      }
      gl.depthMask(true);
      gl.disable(gl.BLEND);
      const carProgram=this.vehicleLights(eye,light,night,weather,this.performanceMode?eventHaze(race.event):null);
      for(const view of cars){
        const {car,gap,visibility}=view;
        const id=this.vehiclePose(view,course,alpha);
        const outlets=EXHAUST_OUTLETS[id];
        if(car.boost>0 && outlets){
          const m=this.model;
          view.nozzles=outlets.map(([x,y,z,radius])=>[
            m[0]*x+m[4]*y+m[8]*z+m[12],m[1]*x+m[5]*y+m[9]*z+m[13],
            m[2]*x+m[6]*y+m[10]*z+m[14],radius]);
          view.forward=[m[8],m[9],m[10]];
        }
        this.drawVehicle(this.vehicleBatch(id,gap,car,this.roadLod),car,id==='harbour-gt'?car.id%4:-1,visibility,carProgram);
        if(useTarget&&blur>.001&&car===race.player)camera.vehicle=vehicleBounds(this.matrix,
          id==='logan-2005'?BSR.loganSpec.height:track.CAR_HEIGHT);
      }
      if(this.fx)this.fx.draw(this,camera,cars,race.time,race);
      if(useTarget)this.composite(camera,blur);
      if(this.fx&&mode==='running')this.fx.drawWind(this,camera,speed,nitro,windy);
      if(this.fx&&storm&&mode!=='events')this.fx.drawRain(this,camera,this.weatherTime,speed);
      if(this.debug&&!race.event.surfaceTrack)this.debugWorld(cars,course.worldStation(camera.s));
      this.renderMirror(mirrorElement,race,alpha,this.carViews,light,night,weather,mode,views);
    }
  }
  Object.assign(BSR,{Renderer,loadImages,RESOLUTIONS,resolutionWidth});
})();
