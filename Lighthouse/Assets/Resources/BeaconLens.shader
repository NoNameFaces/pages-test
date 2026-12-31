Shader "Beacon/Fresnel glow"
{
    SubShader
    {
        Tags { "Queue"="Transparent+100" "RenderType"="Transparent" }
        Pass
        {
            Cull Off ZWrite Off ZTest Always
            Blend One One
            ColorMask RGB
            CGPROGRAM
            #pragma vertex vert
            #pragma fragment frag
            #pragma target 3.0
            #include "UnityCG.cginc"
            float4 _BcnView, _BcnPos, _BcnLight, _BcnBeam;
            struct vary { float4 pos:SV_POSITION; float2 uv:TEXCOORD0; };
            vary vert(appdata_img v)
            {
                vary o;
                o.pos=UnityObjectToClipPos(v.vertex);
                o.uv=v.texcoord.xy;
                return o;
            }
            half4 frag(vary i):SV_Target
            {
                float2 p=(i.uv-_BcnPos.xz)*_BcnView.xy;
                float2 dir=float2(_BcnBeam.x,_BcnBeam.y*_BcnView.z);
                float inv=rsqrt(max(.0001,dot(dir,dir)));
                float lengthwise=dot(p,dir)*inv*inv;
                float across=abs(p.x*dir.y-p.y*dir.x)*inv;
                float width=max(.01,.125+lengthwise*.131);
                float dist=across/width;
                float inside=1.0-smoothstep(.86,1.03,dist);
                float beam=inside*.42+.37*(1.0-smoothstep(.03,1.15,dist));
                float front=1.0-smoothstep(-.20,.58,_BcnBeam.y);
                beam*=smoothstep(.08,.56,lengthwise)*(1.0-smoothstep(.25,11.0,lengthwise));
                beam*=lerp(.35,1.0,front)*lerp(.81,.25,_BcnLight.a);
                float r=length(p);
                float flare=pow(saturate(-_BcnBeam.y),22.0);
                float aura=exp(-2.75*r)*(.75+flare*.66)+.35*exp(-6.9*r);
                float core=exp(-5.3*length(p*float2(.83,1.53)));
                float streak=exp(-24.0*abs(p.y)-1.84*abs(p.x))*(.24+flare*.72);
                float3 rgb=_BcnLight.rgb*(beam+aura+streak)+core*float3(.94,.985,1.0);
                rgb*=lerp(1.0,.57,_BcnLight.a);
                #ifndef UNITY_COLORSPACE_GAMMA
                    rgb=GammaToLinearSpace(saturate(rgb*1.32));
                #endif
                return half4(rgb,0.0);
            }
            ENDCG
        }
    }
}
