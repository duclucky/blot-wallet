# Checks how the built app joins newly read blocks to the packaged history. Uses
# the app's own code on made-up blocks. No window, no network, no saved file.
# Use Windows PowerShell 5.1.
param([string]$App="$PSScriptRoot\..\out\app\Blot.exe")
$ErrorActionPreference="Stop"
$wallet=[Reflection.Assembly]::LoadFile((Resolve-Path $App).Path).GetType("Wallet")
$any=[Reflection.BindingFlags]"Instance,Static,Public,NonPublic"
$self="0x"+("ab"*20)
$bad=0;function Check($name,$ok){if(!$ok){$script:bad++};Write-Output ("{0}  {1}" -f $(if($ok){"pass"}else{"FAIL"}),$name)}
$first=$wallet.GetMethod("LocalSnapshot",$any).Invoke($null,@($self))
$type=$first.GetType();$rows=$type.GetProperty("rows").GetValue($first)
function Extend($from,[long]$low,[long]$high,[bool]$older,[bool]$latest){
  $a=New-Object object[] 6;$a[0]=$low;$a[1]=$high;$a[2]="0x"+("11"*32);$a[3]=$older;$a[4]=$latest;$a[5]=$rows
  $type.GetMethod("Extend").Invoke($from,$a)
}
function Refused($act){try{& $act|Out-Null;$false}catch{$true}}
$tip=$first.last
Check "the packaged history has no gap" ($first.Missing() -eq 0 -and $first.first -eq $first.floor)
$new=Extend $first ($tip+300000) ($tip+300511) $false $true
Check "the newest blocks come first and the gap is counted" ($new.Missing() -eq 299999 -and $new.last -eq $tip+300511 -and $new.first -eq $tip+300000)
$half=Extend $new ($tip+150000) ($tip+299999) $true $false
Check "the gap shrinks from the newest side" ($half.Missing() -eq 149999 -and $half.windows.Count -eq 2)
$whole=Extend $half ($tip-10) ($tip+149999) $true $false
Check "a page that reaches the packaged part closes the gap" ($whole.Missing() -eq 0 -and $whole.windows.Count -eq 1 -and $whole.first -eq $whole.floor)
Check "a page that skips blocks is refused" (Refused {Extend $new ($tip+1) ($tip+299000) $true $false})
Check "without the newest page no gap may open" (Refused {Extend $first ($tip+300000) ($tip+300511) $false $false})
$cut=Extend $first ($tip+1) ($tip+20) $false $false
$cut.windows[0].end=$tip-1000
Check "a shortened packaged part is refused" (Refused {$type.GetMethod("Restore").Invoke($cut,$null)})
exit $bad
