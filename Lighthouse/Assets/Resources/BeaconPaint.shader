Shader "Beacon/Faceted paint"
{
    Properties { _Lantern ("Lamp", Float) = 0 }
    SubShader
    {
        Tags { "RenderType"="Opaque" "Queue"="Geometry" }
        Pass
        {
            CGPROGRAM
            #pragma vertex vert
            #pragma fragment frag
            #pragma target 3.0
            #include "UnityCG.cginc"
            float4 _BcnLight, _BcnBeam;
            float _Lantern;
            struct app { float4 vertex:POSITION; float3 normal:NORMAL; float4 color:COLOR; };
            struct vary { float4 pos:SV_POSITION; float3 color:TEXCOORD0; float y:TEXCOORD1; };
            vary vert(app v)
            {
                vary o;
                o.pos = UnityObjectToClipPos(v.vertex);
                float3 p = mul(unity_ObjectToWorld,v.vertex).xyz;
                o.y = p.y;
                float3 n = UnityObjectToWorldNormal(v.normal);
                float key = saturate(dot(n,float3(-.50,.70,-.51)));
                float rim = saturate(dot(n,float3(.70,.28,.65)));
                float3 ambient = lerp(float3(.53,.60,.79),float3(.74,.82,.91),_BcnLight.a);
                float3 warm = float3(.45,.34,.22) * key;
                float3 edge = lerp(float3(.22,.23,.39),float3(.12,.16,.18),_BcnLight.a) * rim;
                float3 col = v.color.rgb * (ambient + warm) + edge;
                float sweep = saturate(dot(p.xz,_BcnBeam.zw)*2.2);
                float halo = saturate(1.0-abs(p.y-5.25)*1.45);
                col += _BcnLight.rgb * halo * (.09+.19*sweep) * (1.0-.7*_BcnLight.a);
                col = lerp(float3(.075,.135,.235),col,saturate(.57+2.8*p.y));
                col = lerp(col, _BcnLight.rgb*.82+.18, _Lantern);
                o.color = saturate(col);
                return o;
            }
            half4 frag(vary i):SV_Target
            {
                clip(i.y);
                half3 col = i.color;
                #ifndef UNITY_COLORSPACE_GAMMA
                    col = GammaToLinearSpace(col);
                #endif
                return half4(col,1);
            }
            ENDCG
        }
    }
}
