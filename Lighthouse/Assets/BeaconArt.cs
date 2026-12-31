using System.Collections.Generic;
using UnityEngine;

public static class BeaconArt
{
    public static void Build(Transform root, Material vertexColor,
        List<Transform> glowing, List<Transform> details)
    {
        Generate((title, points, colors, indices, group) =>
        {
            var m=new Mesh { name=title };
            m.SetVertices(points);
            m.SetColors(colors);
            m.SetTriangles(indices,0);
            m.RecalculateNormals();
            m.RecalculateBounds();
            var obj=new GameObject(title);
            obj.transform.SetParent(root,false);
            obj.AddComponent<MeshFilter>().sharedMesh=m;
            obj.AddComponent<MeshRenderer>().sharedMaterial=vertexColor;
            if(group==1) glowing.Add(obj.transform);
            if(group==2) details.Add(obj.transform);
        });
    }

    // The player and the small WebGL preview share these exact triangle lists.
    public static void Generate(System.Action<string,List<Vector3>,List<Color32>,List<int>,int> emit)
    {
        var points = new List<Vector3>();
        var colors = new List<Color32>();
        var indices = new List<int>();
        var rng = new System.Random(321);
        float Rand(float a, float b) => Mathf.Lerp(a,b,(float)rng.NextDouble());

        const int ink=0x203049, slate=0x435878, white=0xFFF1CD, red=0xEC4D46,
            wine=0x9E3041, brass=0xFFB954, wood=0x97573F, glass=0x83DEEF;

        void Tri(Vector3 a, Vector3 b, Vector3 c, int rgb)
        {
            int i = points.Count;
            points.Add(a); points.Add(b); points.Add(c);
            var col = new Color32((byte)(rgb>>16),(byte)(rgb>>8),(byte)rgb,255);
            colors.Add(col); colors.Add(col); colors.Add(col);
            indices.Add(i); indices.Add(i+1); indices.Add(i+2);
        }

        // Widths are measured between opposite faces.
        void Shape(float x,float y,float z,float w,float h,float d,
                   float topW,float topD,int color,int sides=4)
        {
            Vector3 bottom = new Vector3(x,y,z), top = bottom + Vector3.up*h;
            float half = Mathf.PI/sides, f = .5f/Mathf.Cos(half);
            Vector3 Ring(int i, float a, float b)
            {
                float t = (2*i+1)*half;
                return new Vector3(a*Mathf.Cos(t)*f,0,b*Mathf.Sin(t)*f);
            }
            for(int i=0;i<sides;i++)
            {
                Vector3 a=bottom+Ring(i,w,d), b=bottom+Ring(i+1,w,d),
                        c=top+Ring(i,topW,topD), e=top+Ring(i+1,topW,topD);
                Tri(a,c,b,color);
                Tri(bottom,a,b,color);
                if(topW>0 && topD>0)
                {
                    Tri(b,c,e,color);
                    Tri(top,e,c,color);
                }
            }
        }
        void Box(float x,float y,float z,float w,float h,float d,int color)
            => Shape(x,y,z,w,h,d,w,d,color);
        void Round(float x,float y,float z,float r,float h,float end,int col,int n=12)
            => Shape(x,y,z,2*r,h,2*r,2*end,2*end,col,n);
        void Tower(float y,float r,float h,float end,int col)
            => Round(0,y,0,r,h,end,col);
        void Finish(string title, int group=0)
        {
            emit(title,points,colors,indices,group);
            points.Clear(); colors.Clear(); indices.Clear();
        }

        // Basalt columns ring a mossy shelf.
        Round(0,-.48f,.14f,3.07f,1.23f,2.34f,0x334969,11);
        Round(0,.71f,.14f,2.39f,.15f,2.34f,0x538963,11);
        Round(0,.86f,.14f,2.34f,.045f,2.28f,0x8DBB6B,11);
        int[] cliffs={0x293A58,0x354E70,0x42597A,0x52698A,0x31435F};
        for(int i=0;i<29;i++)
        {
            float a=2*Mathf.PI*i/29, r=Rand(2.47f,2.91f);
            float x=r*Mathf.Cos(a), z=r*Mathf.Sin(a);
            float h=Rand(.26f,.83f), radius=Rand(.41f,.76f);
            if(z<-1.9f && Mathf.Abs(x)<.95f) h=.18f;
            Round(x,-.36f,z,radius,h+.36f,radius*.81f,cliffs[i%5],6);
            if(h>.6f) Round(x,h,z,radius*.82f,.065f,radius*.76f,0x638F68,6);
        }
        for(int i=0;i<13;i++)
        {
            float z=-.84f-i*.208f, y=.94f-Mathf.Max(0,i-6)*.103f;
            Box(.18f,y-.23f,z,.84f,.23f,.22f,i%2==0?0xE5C399:0xCDAF8B);
        }

        // Five alternating courses; lantern centered at y = 5.25.
        Tower(.89f,.92f,.18f,.86f,slate);
        Tower(1.07f,.83f,.1f,.8f,ink);
        for(int i=0;i<5;i++)
            Tower(1.17f+i*.67f,.78f-i*.055f,.67f,.725f-i*.055f,
                  i%2==0?white:red);
        Tower(4.52f,.54f,.15f,.78f,wine);
        Tower(4.67f,.83f,.09f,.83f,ink);
        Tower(4.76f,.54f,.15f,.51f,white);
        Tower(4.91f,.54f,.07f,.54f,ink);
        Tower(5.54f,.59f,.08f,.59f,ink);
        Tower(5.62f,.66f,.07f,.66f,wine);
        Tower(5.69f,.65f,.41f,.095f,red);
        Tower(6.10f,.09f,.105f,.07f,brass);
        Tower(6.2f,.024f,.32f,.016f,ink);
        Tower(6.5f,.055f,.08f,.035f,red);
        for(int i=0;i<8;i++)
        {
            float a=i*Mathf.PI/4;
            Round(.486f*Mathf.Cos(a),4.98f,.486f*Mathf.Sin(a),
                  .029f,.56f,.029f,ink,5);
        }
        Box(0,1.06f,-.749f,.45f,.69f,.085f,ink);
        Box(0,1.08f,-.8f,.34f,.58f,.034f,wood);
        Box(.107f,1.32f,-.832f,.045f,.045f,.04f,brass);
        Box(0,1.74f,-.8f,.54f,.075f,.22f,wine);
        for(int i=0;i<3;i++)
        {
            float y=2.08f+.91f*i, z=-.697f+.075f*i;
            Box(0,y,z,.21f,.34f,.062f,ink);
            Box(0,y+.04f,z-.033f,.128f,.237f,.02f,glass);
            Box(-z,y,.015f,.062f,.34f,.2f,ink);
            Box(.033f-z,y+.04f,.015f,.018f,.24f,.112f,brass);
        }

        // Keeper's cottage with a long ridge, masonry chimney and wood shutters.
        Box(1.48f,.9f,.29f,1.35f,.79f,1.03f,white);
        Box(1.48f,.9f,.29f,1.42f,.14f,1.1f,slate);
        Shape(1.48f,1.68f,.29f,1.35f,.45f,1.03f,1.35f,.015f,white);
        Shape(1.48f,1.65f,.29f,1.56f,.54f,1.29f,1.56f,.042f,red);
        Box(1.48f,2.165f,.29f,1.63f,.065f,.09f,wine);
        Box(1.48f,1.63f,-.355f,1.59f,.07f,.064f,wine);
        Box(1.91f,1.9f,.54f,.22f,.48f,.22f,slate);
        Box(1.91f,2.37f,.54f,.28f,.08f,.28f,ink);
        Box(1.17f,.975f,-.25f,.31f,.59f,.1f,wood);
        Box(1.8f,1.15f,-.247f,.47f,.35f,.06f,ink);
        Box(1.8f,1.19f,-.288f,.36f,.26f,.026f,brass);
        Box(1.8f,1.18f,-.31f,.035f,.29f,.02f,wood);
        Box(2.17f,1.18f,.25f,.05f,.32f,.34f,ink);
        Box(2.2f,1.22f,.25f,.02f,.23f,.25f,brass);

        void Pine(float x,float z,float s)
        {
            Round(x,.88f,z,.08f*s,.54f*s,.065f*s,wood,6);
            for(int i=0;i<3;i++)
                Round(x,.9f+(.28f+.36f*i)*s,z,(.49f-i*.078f)*s,
                      (.94f-.09f*i)*s,0,
                      i==0?0x125454:i==1?0x177268:0x319376,7);
        }
        Pine(-1.67f,.53f,1.32f);
        Pine(-1.15f,1.52f,1.04f);
        Pine(-1.83f,-.37f,.78f);
        Pine(-1.33f,-.85f,.56f);
        Pine(.52f,1.78f,1.14f);
        Pine(1.42f,1.42f,.82f);
        Finish("The keeper's island");

        Tower(4.98f,.447f,.56f,.447f,0xFFFFFF);
        Finish("Fresnel lantern",1);

        // Additional silhouette details can be disabled in one draw call.
        for(int i=0;i<16;i++)
        {
            float a=i*Mathf.PI/8,b=(i+1)*Mathf.PI/8;
            var p=new Vector3(.764f*Mathf.Cos(a),4.76f,.764f*Mathf.Sin(a));
            var q=new Vector3(.764f*Mathf.Cos(b),4.76f,.764f*Mathf.Sin(b));
            Round(p.x,p.y,p.z,.016f,.287f,.016f,ink,4);
            for(int k=0;k<2;k++)
            {
                Vector3 u=Vector3.up*(.13f+k*.14f);
                Vector3 v=u+Vector3.up*.026f;
                Tri(p+u,p+v,q+u,ink); Tri(q+u,p+v,q+v,ink);
                Tri(q+u,p+v,p+u,ink); Tri(q+v,p+v,q+u,ink);
            }
        }
        for(int i=0;i<45;i++)
        {
            float a=Rand(0,6.283f),r=Rand(1.58f,2.16f);
            float x=Mathf.Cos(a)*r,z=Mathf.Sin(a)*r;
            if(Mathf.Abs(x)<.68f || (x>.7f && z>-.58f)) continue;
            float s=Rand(.04f,.12f);
            Round(x,.9f,z,s,Rand(.06f,.23f),.015f*s,
                  i%6==0?0xFFCE68:0x477B51,5);
        }
        for(int i=0;i<5;i++)
        {
            float z=-1.08f-.52f*i,y=.92f-Mathf.Max(0,i-2)*.222f;
            Box(-.31f,y-.13f,z,.082f,.47f,.082f,wood);
            Box(-.31f,y+.32f,z,.1f,.045f,.1f,white);
        }
        Finish("Railings and coastal flora",2);
    }
}
