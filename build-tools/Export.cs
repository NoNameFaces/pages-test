using System;
using System.IO;
using UnityEngine;

static class Export
{
    public static void Main(string[] args)
    {
        Directory.CreateDirectory(args[0]);
        using var island = new BinaryWriter(File.Create(Path.Combine(args[0],"island.bin")));
        using var extra = new BinaryWriter(File.Create(Path.Combine(args[0],"coast.bin")));
        BeaconArt.Generate((name,positions,tints,indices,group) =>
        {
            if (indices.Count % 3 != 0 || positions.Count != tints.Count) throw new InvalidDataException();
            var dst = group==2 ? extra : island;
            foreach(int i in indices)
            {
                Vector3 p = positions[i];
                Color32 c = tints[i];
                checked {
                    dst.Write((short)Math.Round(p.x*2048));
                    dst.Write((short)Math.Round(p.y*2048));
                    dst.Write((short)Math.Round(p.z*2048));
                }
                dst.Write(c.r); dst.Write(c.g); dst.Write(c.b); dst.Write((byte)group);
            }
            Console.WriteLine("{0}  {1} triangles",name, indices.Count/3);
        });
    }
}
