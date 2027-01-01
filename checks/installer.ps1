# Runs the built installer's own code in a temporary folder. No window, no Start
# menu entry, no change to an installed copy. Use Windows PowerShell 5.1.
param([string]$Setup="$PSScriptRoot\..\out\release\Blot Setup.exe",[string]$Keep="")
$ErrorActionPreference="Stop"
$base=Join-Path ([IO.Path]::GetTempPath()) ("qw-installer-"+[guid]::NewGuid().ToString("N"))
$dir=Join-Path $base "Blot\0.18.1.0";$menu=Join-Path $base "menu"
New-Item -ItemType Directory -Force $dir,$menu|Out-Null;Remove-Item $dir
$type=[Reflection.Assembly]::LoadFile((Resolve-Path $Setup).Path).GetType("Maintenance")
function Apply($a){$type.GetMethod("Apply").Invoke($null,[object[]]([string]$dir,[string]$menu,[string]$a))|Out-Null}
function Refused($a){try{Apply $a;$false}catch{$e=$_.Exception;while($e.InnerException){$e=$e.InnerException};$e.Message}}
$bad=0;function Check($name,$ok){if(!$ok){$script:bad++};Write-Output ("{0}  {1}" -f $(if($ok){"pass"}else{"FAIL"}),$name)}
function Link($exe){$l=(New-Object -ComObject WScript.Shell).CreateShortcut("$menu\Blot.lnk");if($exe){$l.TargetPath=$exe;$l.WorkingDirectory=Split-Path $exe;$l.Save()};$l.TargetPath}
try{
  $old=Join-Path $base "Blot\0.18.0.0\Blot.exe";$other=Join-Path $base "Other\Blot.exe"
  Link $other|Out-Null;Check "refuses an unrelated shortcut" ((Refused install) -like "An unrelated shortcut*")
  Link $old|Out-Null;Check "verify names a shortcut to another version" ((Refused verify) -like "The shortcut opens another version*")
  Apply install;Check "an update moves the shortcut from the older version" ((Link) -eq "$dir\Blot.exe")
  Link $old|Out-Null;Apply remove;Check "remove leaves the other version its shortcut" ((Link) -eq $old)
  Remove-Item "$menu\Blot.lnk"
  Apply install
  $count=@(Get-ChildItem $dir -Recurse -File).Count
  Check "installs $count files and a shortcut" ($count -gt 100 -and (Test-Path "$menu\Blot.lnk"))
  $listed=Get-Content "$dir\FILES.sha256"|ForEach-Object{$h,$n=$_ -split "  ",2;(Get-FileHash (Join-Path $dir $n)).Hash -eq $h}
  Check "every file matches FILES.sha256" ($listed.Count -gt 100 -and $listed -notcontains $false)
  Apply verify;Check "verify accepts a clean copy" $true
  $exe="$dir\blot-core.exe";[IO.File]::AppendAllText($exe,"x")
  Check "verify refuses a changed file" ((Refused verify) -like "*changed*")
  Apply install;Apply verify;Check "repair restores it and keeps the changed copy" (@(Get-ChildItem (Split-Path $dir) -Filter "*.saved-*").Count -eq 1)
  Set-Content "$dir\bin\version.dll" "planted"
  Check "verify refuses an extra file" ((Refused verify) -like "Extra files*")
  Remove-Item "$dir\bin\version.dll"
  if($Keep){Copy-Item $dir $Keep -Recurse}
  Set-Content "$dir\mine.txt" "user file"
  Apply remove
  Check "remove keeps files it did not install" ((Test-Path "$dir\mine.txt") -and @(Get-ChildItem $dir -Recurse -File).Count -eq 1 -and !(Test-Path "$menu\Blot.lnk"))
}finally{Remove-Item $base -Recurse -Force}
exit $bad
