using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Windows.Automation;

// Uses the built app the way a person would, with a throwaway wallet and profile.
// Everything runs on a separate Windows desktop, so it never touches the screen,
// mouse, keyboard or clipboard of the person at the computer. Sends nothing.
// "ui.exe <app folder> [--live]". Live adds two read-only checks through Nym.
// Build with the C# compiler in %SystemRoot%\Microsoft.NET\Framework64\v4.0.30319:
//   csc /platform:x64 /out:out\lab\ui.exe /r:System.Core.dll /r:WPF\UIAutomationClient.dll
//       /r:WPF\UIAutomationTypes.dll /r:WPF\WindowsBase.dll checks\ui.cs
static class Ui {
    [StructLayout(LayoutKind.Sequential,CharSet=CharSet.Unicode)] struct Startup {
        public int size;public string reserved,desktop,title;public int x,y,w,h,cw,ch,fill,flags;public short show,extra;public IntPtr more,input,output,error;
    }
    [StructLayout(LayoutKind.Sequential)] struct Started {public IntPtr process,thread;public int id,threadId;}
    [DllImport("user32.dll",CharSet=CharSet.Unicode,SetLastError=true)] static extern IntPtr CreateDesktop(string name,IntPtr a,IntPtr b,int flags,uint access,IntPtr security);
    [DllImport("user32.dll")] static extern bool CloseDesktop(IntPtr desktop);
    [DllImport("kernel32.dll",CharSet=CharSet.Unicode,SetLastError=true)] static extern bool CreateProcess(string app,StringBuilder line,IntPtr a,IntPtr b,bool inherit,uint flags,IntPtr env,string dir,ref Startup s,out Started p);
    [DllImport("kernel32.dll")] static extern uint WaitForSingleObject(IntPtr h,uint ms);
    [DllImport("kernel32.dll")] static extern bool GetExitCodeProcess(IntPtr h,out int code);

    static AutomationElement window;static int bad;static StreamWriter log;static readonly Stopwatch since=Stopwatch.StartNew();
    static void Check(string name,bool ok,string extra=""){if(!ok)bad++;log.WriteLine((ok?"pass":"FAIL")+"  "+name+(extra==""?"":"  "+extra)+"  @"+(int)since.Elapsed.TotalSeconds+" s");log.Flush();}
    static AutomationElement Find(string id,int seconds=8){
        DateTime from=DateTime.UtcNow,end=from.AddSeconds(seconds);
        do{
            var found=window.FindFirst(TreeScope.Descendants,new PropertyCondition(AutomationElement.AutomationIdProperty,id));
            if(found!=null && !found.Current.IsOffscreen)return found;
            // Below the fold is fine. Still opening is not.
            if(found!=null && (DateTime.UtcNow-from).TotalMilliseconds>400)return found;
            Thread.Sleep(120);
        }while(DateTime.UtcNow<end);
        throw new Exception("Not on the page: "+id);
    }
    static bool Has(string id){return window.FindFirst(TreeScope.Descendants,new PropertyCondition(AutomationElement.AutomationIdProperty,id))!=null;}
    static string Read(string id){return Find(id).Current.Name;}
    static bool Until(Func<bool> test,int seconds=10){
        var end=DateTime.UtcNow.AddSeconds(seconds);
        while(DateTime.UtcNow<end){try{if(test())return true;}catch(ElementNotAvailableException){}catch(Exception e){if(!e.Message.StartsWith("Not on"))throw;}Thread.Sleep(150);}
        return false;
    }
    static void Press(string id){
        var target=Find(id);
        if(!Until(()=>Find(id).Current.IsEnabled,12))throw new Exception("Disabled: "+id);
        ((InvokePattern)Find(id).GetCurrentPattern(InvokePattern.Pattern)).Invoke();Thread.Sleep(250);
    }
    static void Type(string id,string text){((ValuePattern)Find(id).GetCurrentPattern(ValuePattern.Pattern)).SetValue(text);Thread.Sleep(60);}
    static List<string> Words(){
        // One request for all names. Asking control by control is slow.
        var ask=new CacheRequest{AutomationElementMode=AutomationElementMode.None};ask.Add(AutomationElement.NameProperty);
        using(ask.Activate())return window.FindAll(TreeScope.Descendants,Condition.TrueCondition).Cast<AutomationElement>().Select(e=>e.Cached.Name).ToList();
    }
    static bool Says(string text,int seconds=10){return Until(()=>Words().Any(w=>w.Contains(text)),seconds);}

    static int Inside(string app,string home,string part,bool live){
        string pw=Guid.NewGuid().ToString("N"),wrong=Guid.NewGuid().ToString("N"),file=Path.Combine(home,"a.qwallet"),copy=Path.Combine(home,"b.qwallet");
        const string peer="0x5d20Aa91C7e4B386f0D25c18E97b64F3021d3a7c";
        var start=new ProcessStartInfo(Path.Combine(app,"Blot.exe")){UseShellExecute=false,WorkingDirectory=app};
        foreach(var key in new[]{"LOCALAPPDATA","TEMP","TMP"})start.EnvironmentVariables[key]=home;
        var p=Process.Start(start);
        try{
            var end=DateTime.UtcNow.AddSeconds(25);
            while(window==null && DateTime.UtcNow<end){
                window=AutomationElement.RootElement.FindFirst(TreeScope.Children,new AndCondition(new PropertyCondition(AutomationElement.ProcessIdProperty,p.Id),new PropertyCondition(AutomationElement.NameProperty,"Blot")));Thread.Sleep(150);
            }
            if(window==null)throw new Exception("No window");
            Check("opens on the start page",Find("open")!=null && Has("new") && Has("restore") && Has("words"));

            Press("new");Type("path",file);Type("password","short");Type("repeat","short");Press("unlock");
            Check("refuses a short password",Says("12",6) && !File.Exists(file));
            Type("path",file);Type("password",pw);Type("repeat",wrong);Press("unlock");
            Check("refuses passwords that differ",Says("do not match") && !File.Exists(file));
            Type("password",pw);Type("repeat",pw);Press("unlock");
            Check("creates a wallet and opens it",Until(()=>Has("privateBalance"),25) && File.Exists(file));
            string me=Read("address");
            Check("the balance starts under ink",!Words().Any(w=>w=="0.00"));

            if(part=="pay"){
            Press("sendTab");Type("recipient",me);Type("amount","1");Press("review");
            Check("refuses to pay itself",Says("different BSC address"));
            Type("recipient",peer);Type("amount","1.1234567");Press("review");
            Check("refuses a seventh decimal",Says("six decimal places"));
            Check("the public side follows the recipient",Words().Any(w=>w.StartsWith("0x5d20Aa91") && w.Length<42));

            Press("security");Press("contacts");Type("contactName","Mai");Type("contactAddress",peer.Substring(0,41)+"D");Press("saveContact");
            Check("refuses an address with a wrong checksum",!Until(()=>Has("choose0"),3));
            Type("contactName","Mai");Type("contactAddress",peer.ToLowerInvariant());Press("saveContact");
            Check("saves a contact",Until(()=>Has("choose0"),10));
            Press("choose0");
            Check("a contact fills the send form",String.Equals(((ValuePattern)Find("recipient").GetCurrentPattern(ValuePattern.Pattern)).Current.Value,peer,StringComparison.OrdinalIgnoreCase));

            Press("receiveTab");Type("requestAmount","12");Press("makeRequest");
            Check("makes a payment request",Until(()=>Read("requested")=="12.00 cUSDCMock"));
            Press("convertTab");Press("shield");
            Check("opens the conversion form",Has("assetAmount") && Words().Any(w=>w=="What everyone will see"));
            Press("activity");Press("filterReceived");
            Check("activity filters work",!Find("filterReceived").Current.IsEnabled && Find("filterAll").Current.IsEnabled);
            Press("proofs");Check("lists no proof links yet",Says("No proof links on this PC yet"));
            Press("newProof");Press("review");Check("a proof needs a payment",Says("Choose at least one payment"));
            Press("filterProof2");Type("floor","0");Check("a minimum has its own field",Has("floor") && !Find("filterProof2").Current.IsEnabled);

            }else{
            Press("security");Press("check");
            Check("checks the key",Says("passed the local signature check",15));
            Press("recovery");Type("recoveryPassword",wrong);Press("revealWords");
            Check("a wrong password shows no words",Says("Incorrect",15) && !Has("wordSheet"));
            Type("recoveryPassword",pw);Press("revealWords");
            bool shown=Until(()=>Says("Hides in",1),15);
            Check("the right password shows them",shown);
            Check("the words are not exposed to other programs",shown && Words().All(w=>w.Split(' ').Length<24) && !Words().Any(w=>System.Text.RegularExpressions.Regex.IsMatch(w,"^(0[1-9]|1[0-9]|2[0-4]) ")));
            Press("hideWords");
            Press("security");Press("backup");Type("path",copy);Type("current",pw);Type("password",wrong);Type("repeat",wrong);Press("unlock");
            Check("saves an encrypted backup",Says("Backup saved",25) && File.Exists(copy));

            }
            if(live && part=="pay"){
                var t=Stopwatch.StartNew();Press("security");Press("privacy");Press("privacyCheck");
                Check("privacy check passes through Nym",Until(()=>Read("privacyHeadline")=="Checks passed",110),(int)t.Elapsed.TotalSeconds+" s");
                t.Restart();Press("security");Press("gas");
                Check("reads the fee balance through Nym",Until(()=>Read("gasBalance").StartsWith("0.0"),60),(int)t.Elapsed.TotalSeconds+" s");
                Press("wallet");Press("fund");
                Check("test money asks for tBNB first",Says("Add more tBNB",60));
            }
            Press("lock");
            Check("locking returns to the start page",Until(()=>Has("open") && !Has("privateBalance")));
            Press("open");Type("path",file);Type("password",wrong);Press("unlock");
            Check("a wrong password stays locked",Says("password",15) && !Has("privateBalance"));
            Type("path",file);Type("password",pw);Press("unlock");
            Check("reopens the same wallet",Until(()=>Has("privateBalance"),25) && Read("address")==me);
            var saved=Directory.GetFiles(home,"*",SearchOption.AllDirectories).Where(f=>!f.EndsWith("ui.log"));
            Check("no password reaches a file",saved.All(f=>{var s=Encoding.GetEncoding(28591).GetString(File.ReadAllBytes(f));return !s.Contains(pw) && !s.Contains(wrong);}));
        }catch(Exception e){Check("finished without an error",false,e.Message);}
        finally{if(!p.HasExited){p.CloseMainWindow();if(!p.WaitForExit(6000))p.Kill();}}
        return bad==0?0:1;
    }
    [STAThread] static int Main(string[] args){
        if(args.Length>2 && args[0]=="inside"){
            using(log=new StreamWriter(Path.Combine(args[2],"ui.log")))return Inside(args[1],args[2],args[3],args.Length>4);
        }
        // Two wallets on two desktops at once: paying and receiving, then keys and backups.
        string app=Path.GetFullPath(args[0]);int code=0;
        var runs=new[]{"pay","keys"}.Select(part=>{int answer=9;var t=new Thread(()=>answer=Outside(app,part,args.Contains("--live")));t.Start();return new Func<int>(()=>{t.Join();return answer;});}).ToList();
        foreach(var run in runs)code=Math.Max(code,run());
        return code;
    }
    static int Outside(string app,string part,bool live){
        string home=Path.Combine(Path.GetTempPath(),"blot-ui-"+Guid.NewGuid().ToString("N")),name="blot-ui-"+part+"-"+Process.GetCurrentProcess().Id;
        Directory.CreateDirectory(home);
        var desktop=CreateDesktop(name,IntPtr.Zero,IntPtr.Zero,0,0x10000000,IntPtr.Zero);
        if(desktop==IntPtr.Zero)return 3;
        try{
            var s=new Startup{desktop="winsta0\\"+name};s.size=Marshal.SizeOf(s);Started p;
            var line=new StringBuilder("\""+System.Reflection.Assembly.GetExecutingAssembly().Location+"\" inside \""+app+"\" \""+home+"\" "+part+(live?" --live":""));
            if(!CreateProcess(null,line,IntPtr.Zero,IntPtr.Zero,false,0x08000000,IntPtr.Zero,app,ref s,out p))return 4;
            WaitForSingleObject(p.process,400000);int code;GetExitCodeProcess(p.process,out code);
            lock(typeof(Ui))Console.Write(part+"\n"+File.ReadAllText(Path.Combine(home,"ui.log")));return code;
        }finally{CloseDesktop(desktop);Thread.Sleep(300);try{Directory.Delete(home,true);}catch(IOException){Console.WriteLine("left "+home);}}
    }
}
