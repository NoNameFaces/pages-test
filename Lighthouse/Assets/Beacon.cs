using System.Collections.Generic;
using System.Globalization;
using System.Runtime.InteropServices;
using UnityEngine;

public sealed class Beacon : MonoBehaviour
{
#if UNITY_WEBGL && !UNITY_EDITOR
    [DllImport("__Internal")] static extern void BeaconReady();
    [DllImport("__Internal")] static extern void BeaconFrame();
#endif

    readonly List<Transform> extras = new List<Transform>();
    Camera eye;
    Transform sea, optics;
    Mesh screen;
    Material paint, lamp, horizon, lens;
    int tier = 1;
    float day, yaw = 26f, offset = .18f, previousAspect;
    Vector3 tint = new Vector3(81,244,196) / 255f;
    float phase = -1.25f;

    static readonly int LightId = Shader.PropertyToID("_BcnLight");
    static readonly int ViewId = Shader.PropertyToID("_BcnView");
    static readonly int PosId = Shader.PropertyToID("_BcnPos");
    static readonly int BeamId = Shader.PropertyToID("_BcnBeam");

    Transform Panel(string title, Material material, float depth)
    {
        var go = new GameObject(title);
        go.transform.SetParent(eye.transform, false);
        go.transform.localPosition = Vector3.forward * depth;
        go.AddComponent<MeshFilter>().sharedMesh = screen;
        go.AddComponent<MeshRenderer>().sharedMaterial = material;
        return go.transform;
    }

    void Awake()
    {
        eye = new GameObject("Coastal camera").AddComponent<Camera>();
        eye.transform.SetParent(transform, false);
        eye.orthographic = true;
        eye.nearClipPlane = .1f;
        eye.farClipPlane = 100f;
        eye.allowHDR = false;
        eye.clearFlags = CameraClearFlags.SolidColor;
        eye.backgroundColor = new Color(.045f,.075f,.18f);

        paint = new Material(Resources.Load<Shader>("BeaconPaint"));
        lamp = new Material(paint);
        lamp.SetFloat("_Lantern", 1f);
        var lit = new List<Transform>();
        BeaconArt.Build(transform, paint, lit, extras);
        foreach (var obj in lit) obj.GetComponent<MeshRenderer>().sharedMaterial = lamp;

        screen = new Mesh { name = "Coastal panorama" };
        screen.vertices = new [] { new Vector3(-.5f,-.5f,0), new Vector3(-.5f,.5f,0),
                                  new Vector3(.5f,.5f,0), new Vector3(.5f,-.5f,0) };
        screen.uv = new [] { Vector2.zero, Vector2.up, Vector2.one, Vector2.right };
        screen.triangles = new [] { 0,1,2,0,2,3 };
        screen.RecalculateBounds();
        horizon = new Material(Resources.Load<Shader>("BeaconHorizon"));
        lens = new Material(Resources.Load<Shader>("BeaconLens"));
        sea = Panel("Tidal waters", horizon, 80f);
        optics = Panel("Lighthouse optics", lens, 1f);
        Apply();
    }

    void Start()
    {
#if UNITY_WEBGL && !UNITY_EDITOR
        BeaconReady();
#endif
    }

    // tier, day, hex RGB, orbit in degrees, horizontal shift in viewport widths
    [UnityEngine.Scripting.Preserve]
    public void SetView(string value)
    {
        if (string.IsNullOrEmpty(value)) return;
        var p = value.Split(',');
        var inv = CultureInfo.InvariantCulture;
        if (p.Length != 5 || !int.TryParse(p[0],NumberStyles.Integer,inv,out int q) ||
            (p[1] != "0" && p[1] != "1") || p[2].Length != 6 ||
            !uint.TryParse(p[2],NumberStyles.HexNumber,inv,out uint rgb) ||
            !float.TryParse(p[3],NumberStyles.Float,inv,out float heading) ||
            !float.TryParse(p[4],NumberStyles.Float,inv,out float shift) ||
            float.IsNaN(heading) || float.IsInfinity(heading) ||
            float.IsNaN(shift) || float.IsInfinity(shift)) return;
        tier = Mathf.Clamp(q,0,2);
        day = p[1] == "1" ? 1f : 0f;
        tint = new Vector3((rgb >> 16) & 255, (rgb >> 8) & 255, rgb & 255) / 255f;
        yaw = heading % 360f;
        offset = Mathf.Clamp(shift,0f,.22f);
        if (eye != null) Apply();
    }

    void Apply()
    {
        Application.targetFrameRate = tier == 0 ? 30 : 60;
        foreach (var obj in extras) obj.gameObject.SetActive(tier > 0);
        Shader.SetGlobalVector(LightId,new Vector4(tint.x,tint.y,tint.z,day));
        Frame();
        Sweep();
    }

    void Frame()
    {
        float aspect = previousAspect = Mathf.Max(.1f, eye.aspect);
        const float pitch = 12f;
        float sine = Mathf.Sin(pitch * Mathf.Deg2Rad), cosine = Mathf.Cos(pitch * Mathf.Deg2Rad);
        float height = Mathf.Max(9.8f, 3.93f / (aspect * (.5f - offset)));
        float width = height * aspect;
        eye.orthographicSize = height * .5f;
        eye.transform.rotation = Quaternion.Euler(pitch, -yaw, 0f);
        eye.transform.position = new Vector3(0f,2.35f,0f) - eye.transform.forward * 23f
                               - eye.transform.right * (offset * width);
        sea.localScale = optics.localScale = new Vector3(width,height,1f);
        // Project once so sea foam, island foot, lens and glass agree after resizing.
        Shader.SetGlobalVector(ViewId,new Vector4(width,height,sine,tier));
        Shader.SetGlobalVector(PosId,new Vector4(.5f+offset, .5f-2.35f*cosine/height,
                                                 .5f+2.90f*cosine/height,cosine));
    }

    void Sweep()
    {
        float relative = phase - yaw * Mathf.Deg2Rad;
        Shader.SetGlobalVector(BeamId, new Vector4(Mathf.Sin(relative), -Mathf.Cos(relative),
                                                   Mathf.Sin(phase), -Mathf.Cos(phase)));
    }

    void Update()
    {
#if UNITY_WEBGL && !UNITY_EDITOR
        BeaconFrame();
#endif
        if (Mathf.Abs(previousAspect - eye.aspect) > .0001f) Frame();
        phase = Mathf.Repeat(phase + Mathf.Min(Time.deltaTime,.1f) * .45f, 2f*Mathf.PI);
        Sweep();
    }

    void OnDestroy()
    {
        Destroy(paint); Destroy(lamp); Destroy(horizon); Destroy(lens); Destroy(screen);
    }
}
