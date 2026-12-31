Shader "Beacon/Tidal horizon"
{
    SubShader
    {
        Tags { "Queue"="Background" "RenderType"="Opaque" }
        Pass
        {
            Cull Off ZWrite Off ZTest Always
            CGPROGRAM
            #pragma vertex vert
            #pragma fragment frag
            #pragma target 3.0
            #include "UnityCG.cginc"
            float4 _BcnView, _BcnLight, _BcnPos, _BcnBeam;
            struct vary { float4 pos:SV_POSITION; float2 uv:TEXCOORD0; };
            vary vert(appdata_img v)
            {
                vary o;
                o.pos = UnityObjectToClipPos(v.vertex);
                o.uv = v.texcoord.xy;
                return o;
            }
            float hash(float2 p)
            {
                float3 q=frac(p.xyx*float3(.1031,.11369,.13787));
                q+=dot(q,q.yzx+19.19);
                return frac((q.x+q.y)*q.z);
            }
            float ridge(float x)
            {
                float a=floor(x);
                return lerp(hash(float2(a,4)),hash(float2(a+1,4)),frac(x));
            }
            float stars(float2 p,float grid,float t)
            {
                float2 c=p*grid;
                float n=hash(floor(c));
                float2 d=abs(frac(c)-.19-.62*frac(n*float2(87,213)));
                float v=1.0-smoothstep(.012,.072,length(d));
                if(n>.982)
                    v+=.52*(1.0-smoothstep(.006,.026,min(d.x,d.y)))*
                       (1.0-smoothstep(.02,.21,max(d.x,d.y)));
                return step(.83,n)*v*(.72+.27*sin(t*1.8+n*181.0));
            }
            float ripples(float2 p,float speed)
            {
                float row=floor(p.y);
                float seed=hash(float2(row,7.7));
                float a=p.x+seed*18.0+speed*(.13+seed*.17);
                float cell=hash(float2(floor(a),row));
                float w=.12+.25*cell;
                float lineX=1.0-smoothstep(w-.032,w+.032,abs(frac(a)-.5));
                float lineY=1.0-smoothstep(.12,.23,abs(frac(p.y)-.5));
                return lineX*lineY*cell*cell*(.68+.32*sin(speed+seed*42.0));
            }
            half4 frag(vary i):SV_Target
            {
                float2 uv=i.uv;
                float t=_Time.y;
                float day=_BcnLight.a, quality=_BcnView.w;
                float2 p=(uv-_BcnPos.xy)*_BcnView.xy;
                float moonX=-2.3;
                float horizon=.56;
                float3 col;
                if(uv.y>=horizon)
                {
                    float h=saturate((uv.y-horizon)/(1.0-horizon));
                    float3 skyTop=lerp(float3(.033,.057,.165),float3(.24,.61,.925),day);
                    float3 skyMid=lerp(float3(.206,.258,.566),float3(.58,.838,1.0),day);
                    float3 sunset=lerp(float3(.982,.54,.488),float3(1.0,.925,.74),day);
                    col=lerp(sunset,skyMid,smoothstep(.0,.40,h));
                    col=lerp(col,skyTop,smoothstep(.27,1.04,h));
                    float2 sky=float2(p.x,(uv.y-.5)*_BcnView.y);
                    float2 d=sky-float2(moonX,3.72);
                    float radius=length(d);
                    float disc=1.0-smoothstep(.421,.442,radius);
                    float crescent=smoothstep(.39,.412,length(d-float2(.162,.108)));
                    float3 glow=lerp(float3(.22,.39,.65),float3(.99,.72,.30),day);
                    col+=glow*(.32*exp(-1.53*radius)+.14*exp(-6.0*abs(radius-.43)));
                    if(day<.5)
                    {
                        float spark=stars(sky,2.48,t);
                        if(quality>1.5) spark+=.54*stars(sky+3.7,4.47,t);
                        col+=float3(.89,.936,1)*spark*smoothstep(.28,.72,h)*(1.0-disc);
                    }
                    col=lerp(col,float3(1.0,.96,.815),disc*lerp(crescent,1.0,day));
                    if(quality>.5)
                    {
                        float2 c=sky*float2(.42,5.4);
                        float cloud=ripples(c,-t*.075);
                        col+=float3(.98,.68,.52)*cloud*(1.0-smoothstep(.27,.69,h))*.24;
                    }
                    float farHill=.046+.208*ridge(p.x*.52+14.0)+.043*ridge(p.x*2.41);
                    float nearHill=.013+.121*ridge(p.x*.74-7.1)+.027*ridge(p.x*3.54);
                    float3 distant=lerp(float3(.315,.304,.556),float3(.49,.712,.801),day);
                    float3 close=lerp(float3(.146,.192,.392),float3(.23,.513,.653),day);
                    col=lerp(col,distant,1.0-smoothstep(farHill,farHill+.005,h));
                    col=lerp(col,close,1.0-smoothstep(nearHill,nearHill+.005,h));
                }
                else
                {
                    float depth=saturate(uv.y/horizon);
                    float2 w=float2(p.x,p.y/_BcnView.z);
                    float3 deep=lerp(float3(.028,.084,.185),float3(.052,.316,.514),day);
                    float3 shallows=lerp(float3(.177,.291,.597),float3(.132,.666,.759),day);
                    float3 edge=lerp(float3(.477,.459,.743),float3(.648,.856,.931),day);
                    col=lerp(deep,shallows,depth);
                    col=lerp(col,edge,smoothstep(.57,1.0,depth));
                    float wave=ripples(w*float2(1.4,3.4),t);
                    float glitter=ripples(w*float2(2.8,5.28),-t*.87);
                    if(quality>1.5) glitter+=.48*ripples(w*float2(4.2,9.5),t*.71);
                    col+=float3(.33,.64,.87)*(.35*wave+.24*glitter);
                    float r=length(w);
                    float wobble=.12*sin(w.x*5.6+t)+.15*cos(w.y*4.2+t*1.3);
                    float ring=r+wobble+.057*sin(8.0*r-2.0*t);
                    col*=.67+.33*smoothstep(2.8,4.6,ring);
                    float foam=1.0-smoothstep(.018,.12,abs(ring-3.37));
                    if(quality>.5)
                        foam+=.52*(1.0-smoothstep(.015,.064,abs(ring-3.69-.14*sin(t))));
                    col+=float3(.61,.89,.96)*foam*(.11+.46*glitter+.25*wave);
                    float moonshine=exp(-abs(w.x-moonX+.15*wobble)*(1.7+1.3*depth));
                    col+=float3(1,.85,.56)*moonshine*(.073+.58*wave+.46*glitter);
                    float reflection=exp(-abs(w.x+.35*wobble)*1.64)*(1.0-smoothstep(-5.0,-1.0,w.y));
                    float sweep=saturate(-_BcnBeam.y);
                    col+=_BcnLight.rgb*reflection*(.12+.62*wave+.75*glitter)*
                         (.5+.5*sweep)*(1.0-day*.69);
                }
                col=saturate(col);
                #ifndef UNITY_COLORSPACE_GAMMA
                    col=GammaToLinearSpace(col);
                #endif
                return half4(col,1);
            }
            ENDCG
        }
    }
}
