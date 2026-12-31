using System;
using System.IO;
using System.Linq;
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEditor.Build.Reporting;
using UnityEngine;
using UnityEngine.SceneManagement;

public static class BeaconBuilder
{
    const string PathInProject = "Assets/Lighthouse.unity";

    [MenuItem("Lighthouse/Open scene")]
    public static void Open()
    {
        if (!Application.isBatchMode && !EditorSceneManager.SaveCurrentModifiedScenesIfUserWantsTo()) return;
        if (File.Exists(PathInProject)) {
            EditorSceneManager.OpenScene(PathInProject);
            return;
        }
        var scene=EditorSceneManager.NewScene(NewSceneSetup.EmptyScene,NewSceneMode.Single);
        new GameObject("Beacon").AddComponent<Beacon>();
        if (!EditorSceneManager.SaveScene(scene, PathInProject)) throw new Exception("Cannot save scene");
        EditorBuildSettings.scenes = new [] { new EditorBuildSettingsScene(PathInProject,true) };
    }

    [MenuItem("Lighthouse/Build Web player")]
    public static void Build()
    {
        if (!BuildPipeline.IsBuildTargetSupported(BuildTargetGroup.WebGL,BuildTarget.WebGL))
            throw new Exception("Install Web Build Support for this Unity version.");
        if (EditorUserBuildSettings.activeBuildTarget != BuildTarget.WebGL)
            throw new Exception("Switch to the Web build profile first, or use -buildTarget WebGL.");
        Open();
        if(SceneManager.GetActiveScene().path!=PathInProject) throw new OperationCanceledException("Lighthouse scene was not opened.");
        PlayerSettings.productName = "Cloud Lighthouse";
        PlayerSettings.WebGL.compressionFormat = WebGLCompressionFormat.Disabled;
        PlayerSettings.WebGL.dataCaching = false;
        PlayerSettings.colorSpace = ColorSpace.Gamma;
        var project=Directory.GetParent(Application.dataPath).FullName;
        var staging=Path.Combine(project, "Builds", "BeaconOutput");
        Directory.CreateDirectory(staging);
        var result=BuildPipeline.BuildPlayer(new BuildPlayerOptions {
            scenes = new[] {PathInProject}, target=BuildTarget.WebGL,
            locationPathName=staging, options=BuildOptions.None
        });
        if (result==null || result.summary.result!=BuildResult.Succeeded)
            throw new Exception("Unity Web build failed. See the first BuildPipeline error in the Console.");
        var web = Path.GetFullPath(Path.Combine(project, "..", "unity"));
        var dst=Path.Combine(web,"Build");
        Directory.CreateDirectory(dst);
        string Copy(string ext) {
            string src=Directory.GetFiles(Path.Combine(staging,"Build"), "*"+ext).Single();
            string leaf="Beacon"+ext;
            File.Copy(src,Path.Combine(dst,leaf),true);
            return "Build/"+leaf;
        }
        var loader=Copy(".loader.js");
        var data=Copy(".data");
        var framework=Copy(".framework.js");
        var code=Copy(".wasm");
        File.WriteAllText(Path.Combine(web,"player.js"), "window.BEACON_PLAYER={loader:'"+loader+
            "',dataUrl:'"+data+"',frameworkUrl:'"+framework+"',codeUrl:'"+code+"'};\n");
        Debug.Log("Built Unity player in "+dst);
    }
}
