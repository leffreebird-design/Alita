Set fso = CreateObject("Scripting.FileSystemObject")
Set shell = CreateObject("WScript.Shell")
dir = fso.GetParentFolderName(WScript.ScriptFullName)
cmd = "cmd.exe /c """ & fso.BuildPath(dir, "lancer_nyx_jarvis.bat") & """"
shell.CurrentDirectory = dir
shell.Run cmd, 0, False
