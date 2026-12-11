Option Explicit
Dim sh, fs, base, runtime, target
Set sh = CreateObject("WScript.Shell")
Set fs = CreateObject("Scripting.FileSystemObject")
base = fs.GetParentFolderName(fs.GetParentFolderName(WScript.ScriptFullName))
runtime = WScript.Arguments(0)
target = fs.BuildPath(base, "start.mjs")
If Not fs.FileExists(target) Then
  MsgBox "Jobs Finder is missing. Run Setup-Windows.cmd again.", 48, "TNet Jobs Finder"
  WScript.Quit 1
End If
sh.CurrentDirectory = base
sh.Run Chr(34) & runtime & Chr(34) & " " & Chr(34) & target & Chr(34), 0, False
