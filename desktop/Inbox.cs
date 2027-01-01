using System;
using System.IO;
using System.Linq;
using System.Collections.Generic;
using System.Diagnostics;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Media;
using System.Security.Cryptography;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using Obj=System.Collections.Generic.Dictionary<string,object>;

sealed partial class Wallet {
    Process watcher;
    CancellationTokenSource watching;
    bool liveInbox;
    sealed class BlockWindow {
        public long start {get;set;}
        public long end {get;set;}
    }
    // Track only successfully scanned finalized windows. A saved event alone
    // cannot establish that the surrounding blocks were searched.
    sealed class Ledger {
        public string account {get;set;}
        public long last {get;set;}
        public long first {get;set;}
        public string anchor {get;set;}
        public List<Obj> rows {get;set;}
        public List<BlockWindow> windows {get;set;}
        public long? restartAt {get;set;}
        public long floor {get;set;}
        public int batchWidth {get;set;}
        public long snapshotThrough {get;set;}
        public bool liveChecked {get;set;}
        public long Missing(){
            if(last==0)return 0;
            return last-floor+1-windows.Sum(w=>w.end-w.start+1);
        }
        public void Restore(){
            // The packaged part must stay whole. Blocks after it may have a gap that is still being filled.
            if(snapshotThrough!=0 && (floor!=TokenStart || snapshotThrough<TokenStart || snapshotThrough>last ||
                windows==null || windows.Count==0 || windows[0].start!=floor || windows[0].end<snapshotThrough))
                throw new InvalidDataException();
            if(batchWidth!=0 && !new[]{625,1250,2500,5000,10000,20000,40000,80000}.Contains(batchWidth))
                throw new InvalidDataException();
            if(last==0 && rows.Count==0){windows=new List<BlockWindow>();floor=first=0;return;}
            if(last<=0 || first<0 || first>last || last>9007199254740991L || String.IsNullOrEmpty(anchor))
                throw new InvalidDataException();
            if(windows==null){
                // The previous format remembered just the leading window.
                floor=rows.Aggregate(first,(n,r)=>Math.Min(n,Convert.ToInt64(r["block"])));
                windows=new List<BlockWindow>{new BlockWindow{start=first,end=last}};
            }
            if(windows.Count==0 || windows.Last().start!=first || windows.Last().end!=last || floor<0)
                throw new InvalidDataException();
            long prior=-2;
            foreach(var w in windows){
                if(w.start<floor || w.start<=prior+1 || w.end<w.start || w.end>last)throw new InvalidDataException();
                prior=w.end;
            }
            if(rows.Any(r=>Convert.ToInt64(r["block"])<floor || Convert.ToInt64(r["block"])>last || r.ContainsKey("actual") || r.ContainsKey("balance")))
                throw new InvalidDataException();
        }
        public Ledger Extend(long low,long high,string hash,bool older,bool latest,List<Obj> updated){
            if(low<0 || low>high || high>9007199254740991L || (older && high+1!=first) ||
               (!older && (high<last || (!latest && last>0 && low>last+1))))
                throw new InvalidDataException();
            var next=new List<BlockWindow>();
            foreach(var w in windows.Concat(new[]{new BlockWindow{start=low,end=high}}).OrderBy(w=>w.start)){
                if(next.Count==0 || next.Last().end+1<w.start)next.Add(new BlockWindow{start=w.start,end=w.end});
                else next.Last().end=Math.Max(next.Last().end,w.end);
            }
            var saved=new Ledger{account=account,batchWidth=batchWidth,snapshotThrough=snapshotThrough,liveChecked=snapshotThrough!=0,windows=next,first=next.Last().start,last=next.Last().end,
                floor=last==0?Math.Min(restartAt??low,low):Math.Min(floor,low),anchor=older?anchor:hash,rows=updated};
            saved.Restore();
            return saved;
        }
    }
    const long TokenStart=143691546;
    Ledger ledger;
    // Keep prior coverage available to older installs, but never grant it dual-source status.
    string VerifiedPath(){return InboxPath()+".dual";}
    // Versions before 0.18 cannot read a gap, so they keep their own ".quick" file.
    string RecentPath(){return InboxPath()+".recent";}
    string InboxPath(){
        using(var h=SHA256.Create()){
            var name=BitConverter.ToString(h.ComputeHash(Encoding.ASCII.GetBytes("97/"+account))).Replace("-","");
            return Path.Combine(Environment.GetEnvironmentVariable("LOCALAPPDATA"),"QuantumWallet97","history-"+name+".dpapi");
        }
    }
    void LoadInbox(){
        if(ledger!=null && ledger.account==account)return;
        // Never overwrite independently verified history with a release snapshot.
        // A direct rebuild takes precedence, even if it was paused part-way.
        var path=VerifiedPath();
        bool quick=!File.Exists(path);
        if(quick){
            path=RecentPath();
            if(!File.Exists(path))path=InboxPath()+".quick";
        }
        if(!File.Exists(path)){
            ledger=LocalSnapshot(account);
            return;
        }
        var raw=ProtectedData.Unprotect(File.ReadAllBytes(path),null,DataProtectionScope.CurrentUser);
        try{
            var saved=codec.Deserialize<Ledger>(Encoding.UTF8.GetString(raw));
            if(saved.account!=account || saved.rows==null)throw new InvalidDataException();
            saved.Restore();
            if(quick!=(saved.snapshotThrough!=0) || (quick && !saved.liveChecked))throw new InvalidDataException();
            ledger=saved;
            if(ledger.batchWidth!=0)repairWidth=ledger.batchWidth;
        }finally{Array.Clear(raw,0,raw.Length);}
    }
    void UpdateInbox(Obj found,bool older,bool latest){
        var sources=(System.Collections.IList)found["sources"];
        if(sources.Count!=2 || (string)sources[0]!="bnb" ||
           ((string)sources[1]!="publicnode" && (string)sources[1]!="onfinality" && (string)sources[1]!="pinax"))throw new InvalidDataException();
        long first=Convert.ToInt64(found["from"]),last=Convert.ToInt64(found["to"]);
        if(first>last || (older && last+1!=ledger.first) || (!older && !latest && ledger.last>0 && first>ledger.last+1) || (latest && last<ledger.last))
            throw new InvalidDataException();
        var rows=ledger.rows.Where(x=>Convert.ToInt64(x["block"])<first || Convert.ToInt64(x["block"])>last).ToList();
        foreach(Obj row in (System.Collections.IList)found["rows"]){
            if(Convert.ToInt64(row["block"])<first || Convert.ToInt64(row["block"])>last || row.ContainsKey("actual") || (Str(row,"from")!=account && Str(row,"to")!=account))throw new InvalidDataException();
            rows.Add(row);
        }
        if(rows.GroupBy(x=>Str(x,"hash")+"/"+x["index"]).Any(group=>group.Count()>1))throw new InvalidDataException();
        SaveLedger(ledger.Extend(first,last,Str(found,"anchor"),older,latest,
            rows.OrderByDescending(x=>Convert.ToInt64(x["block"])).ThenByDescending(x=>Convert.ToInt32(x["index"])).ToList()));
    }
    void SaveLedger(Ledger next){
        var path=next.snapshotThrough!=0?RecentPath():VerifiedPath();
        Directory.CreateDirectory(Path.GetDirectoryName(path));
        var temp=path+"."+Guid.NewGuid().ToString("N")+".tmp";
        var data=Encoding.UTF8.GetBytes(codec.Serialize(next));
        try{
            var encrypted=ProtectedData.Protect(data,null,DataProtectionScope.CurrentUser);
            using(var f=new FileStream(temp,FileMode.CreateNew,FileAccess.Write,FileShare.None)){f.Write(encrypted,0,encrypted.Length);f.Flush(true);}
            if(File.Exists(path))File.Replace(temp,path,null);else File.Move(temp,path);
            ledger=next;
        }finally{Array.Clear(data,0,data.Length);if(File.Exists(temp))File.Delete(temp);}
    }
    // Consent is scoped to this wallet and Windows profile. Automatic Zama
    // reads are separate and always reset when the wallet locks.
    readonly Stopwatch liveTime=new Stopwatch();
    bool autoConnect,connectPending,autoBalance,refreshPending,unread,scanning;
    Task passive;
    string passiveLabel="",syncMessage="";
    Action redraw;
    TextBlock syncLine;
    byte[] sealedAmount;
    long freshUntil;
    int changeId;
    double scanAt;
    string OptionsPath(){return InboxPath()+".options";}
    void StartPrivateSession(){
        try{
            var path=OptionsPath();
            if(File.Exists(path)){
                var raw=ProtectedData.Unprotect(File.ReadAllBytes(path),Encoding.UTF8.GetBytes(account),DataProtectionScope.CurrentUser);
                if(raw.Length==2){autoConnect=raw[0]==1;liveInbox=raw[1]==1;}
            }
        }catch{autoConnect=liveInbox=false;}
        liveTime.Restart();connectPending=autoConnect;
        scanAt=0;
    }
    bool SaveOptions(bool connect,bool watch){
        try{
            var path=OptionsPath();
            Directory.CreateDirectory(Path.GetDirectoryName(path));
            var data=ProtectedData.Protect(new byte[]{(byte)(connect?1:0),(byte)(watch?1:0)},Encoding.UTF8.GetBytes(account),DataProtectionScope.CurrentUser);
            var temp=path+"."+Guid.NewGuid().ToString("N")+".tmp";
            try{
                File.WriteAllBytes(temp,data);
                if(File.Exists(path))File.Replace(temp,path,null);else File.Move(temp,path);
            }finally{if(File.Exists(temp))File.Delete(temp);}
            autoConnect=connect;
            if(!autoConnect)connectPending=false;
            if(watch!=liveInbox){
                liveInbox=watch;
                if(watch){scanAt=0;SyncText("Starting private checks…");}
                else{StopWatch();autoBalance=false;ForgetBalance();SyncText("Updates paused.");if(redraw!=null)redraw();}
            }
            return true;
        }catch{Notice("Could not save preferences. Lock to stop all connections.",true);return false;}
    }
    CheckBox Option(string id,string label,bool enabled,Func<bool,bool> apply){
        var b=Tick(id,label);b.IsChecked=enabled;
        b.Click+=delegate{bool next=b.IsChecked==true;if(!apply(next))b.IsChecked=!next;};
        return b;
    }
    void SyncText(string value){syncMessage=value;if(syncLine!=null)syncLine.Text=value;}
    void ForgetBalance(){
        if(sealedAmount!=null){
            Array.Clear(sealedAmount,0,sealedAmount.Length);
            if(unread)SyncText("New activity. Check payment details in Activity.");
        }
        sealedAmount=null;freshUntil=0;refreshPending=false;changeId++;
    }
    bool ShowUpdated(){
        if(sealedAmount==null || liveTime.ElapsedMilliseconds>=freshUntil || !MayReveal(privacyEpoch))return false;
        try{
            var raw=ProtectedData.Unprotect(sealedAmount,null,DataProtectionScope.CurrentUser);
            try{revealBalance(new Obj{{"balance",Encoding.ASCII.GetString(raw)}});return true;}
            finally{Array.Clear(raw,0,raw.Length);}
        }catch{return false;}finally{ForgetBalance();}
    }
    async Task Observe(string action,int initial,int revision){
        var watch=Stopwatch.StartNew();
        var p=core;
        var visibility=privacyEpoch;
        try{
            var req=codec.Serialize(new{cmd="observe",action=action,address=account});
            await p.StandardInput.WriteLineAsync(req);
            await p.StandardInput.FlushAsync();
            var reply=await p.StandardOutput.ReadLineAsync();
            if(initial!=epoch || ExpireSession())return;
            if(reply==null)throw new IOException();
            var env=codec.Deserialize<Obj>(reply);
            var r=env.ContainsKey("ok")?(Obj)env["ok"]:new Obj();
            if(Environment.GetEnvironmentVariable("BLOT_QA_TIMING")=="1" && r.ContainsKey("timing")){
                Console.WriteLine(codec.Serialize(new {action="auto-"+action,ms=watch.ElapsedMilliseconds,events=r["timing"]}));
                Console.Out.Flush();
            }
            var answer=r.ContainsKey("answer")?r["answer"] as Obj:null;
            if(action=="connect"){
                lastRoute=ChainChecked(answer)?
                    "Connected through Nym":"Nym unavailable. Retry in Settings.";
            }else if(revision==changeId && autoBalance && liveInbox && MayReveal(visibility) && revealBalance!=null){
                if(answer==null || !answer.ContainsKey("balance")){
                    SyncText("New activity. Select Show balance to check again.");return;
                }
                var raw=Encoding.ASCII.GetBytes(Str(answer,"balance"));
                try{sealedAmount=ProtectedData.Protect(raw,null,DataProtectionScope.CurrentUser);}
                finally{Array.Clear(raw,0,raw.Length);}
                freshUntil=liveTime.ElapsedMilliseconds+30000;
                SyncText("Balance updated. Select Show balance to view.");
            }
        }catch{
            if(initial==epoch){Lock();Notice("Private session ended. Unlock to reconnect.",true);}
        }finally{if(initial==epoch)passiveLabel="";}
    }
    void PrivateTick(){
        if(account=="")return;
        if(sealedAmount!=null && liveTime.ElapsedMilliseconds>=freshUntil)ForgetBalance();
        if(liveInbox && !scanning && liveTime.Elapsed.TotalSeconds>=scanAt)Scan(false,false,true);
        if(busy || !IsActive || (passive!=null && !passive.IsCompleted))return;
        if(connectPending){
            connectPending=false;passiveLabel="Connecting to Nym";
            passive=Observe("connect",epoch,changeId);
        }else if(refreshPending && liveInbox && autoBalance && revealBalance!=null && session.Elapsed.TotalSeconds<265){
            refreshPending=false;passiveLabel="Refreshing private balance";
            passive=Observe("balance",epoch,changeId);
        }
    }
    void StopWatch(){
        if(watching!=null){watching.Cancel();watching.Dispose();watching=null;}
        scanning=false;
        var p=watcher;watcher=null;
        if(p!=null){
            try{if(!p.HasExited)p.Kill();}catch(InvalidOperationException){}catch(System.ComponentModel.Win32Exception){}
            p.Dispose();
        }
    }
    void ClearInbox(){
        repairWidth=10000;widest=80000;contacts=null;ledger=null;autoConnect=connectPending=liveInbox=autoBalance=unread=false;
        ForgetBalance();passive=null;passiveLabel=syncMessage="";redraw=null;syncLine=null;
    }
    // Recent blocks hold many transfers. A page of 40,000 of them stalls in the mixnet.
    const int RecentPage=20000;
    int repairWidth=10000,widest=80000;
    void ReduceWidth(int width){
        // Do not grow back to a size that just failed.
        widest=repairWidth=Math.Max(625,width/2);
        ledger.batchWidth=repairWidth;
        SaveLedger(ledger);
    }
    void PauseHistory(){
        StopWatch();
        scanAt=liveTime.Elapsed.TotalSeconds+20;
        SyncText("Sync stopped. Completed blocks are saved.");
        if(redraw!=null)redraw();
    }
    bool LongBreak(){
        // The file time only decides the order of the work, never what counts as checked.
        var path=ledger.snapshotThrough!=0?RecentPath():VerifiedPath();
        return !File.Exists(path) || (DateTime.UtcNow-File.GetLastWriteTimeUtc(path)).TotalHours>1;
    }
    async void Scan(bool older,bool latest=false,bool automatic=false,bool full=false){
        if(scanning || account=="" || ExpireSession())return;
        Ledger preview=null;
        scanning=true;
        var current=watching??(watching=new CancellationTokenSource());
        var token=current.Token;
        try{
            LoadInbox();
            if(ledger.snapshotThrough!=0){
                if(full){
                    preview=ledger;
                    ledger=new Ledger{account=account,rows=new List<Obj>(),windows=new List<BlockWindow>(),restartAt=TokenStart};
                }
            }
            // After a long break, look at the newest blocks first and fill the gap behind them.
            // Someone who was just paid should not wait for days of older blocks.
            if(!older && !full && ledger.last>0 && LongBreak())latest=true;
            if(redraw!=null)redraw();
            if(watcher==null || watcher.HasExited){
                if(watcher!=null)watcher.Dispose();
                watcher=LaunchCore("--watch");
            }
            var p=watcher;
            // Every archive batch verifies the saved tip and current finality.
            // Resume there first. Fetch the newest page once the older span is complete.
            bool refreshAtEnd=full && ledger.first>TokenStart && ledger.Missing()==0;
            if(refreshAtEnd){
                older=true;latest=false;
                // Warm a resumed tunnel with a smaller first response after a slow window.
                if(repairWidth<=5000)repairWidth=Math.Max(625,repairWidth/2);
            }
            bool more=false;
            int backPages=0,deltaWidth=5000;
            bool waited=false,again=false;
            do{
                if(token.IsCancellationRequested || ExpireSession())return;
                bool repair=older && (full || ledger.Missing()>0);
                bool forward=!older && !latest && ledger.last>0;
                int width=repair?(full?repairWidth:Math.Min(repairWidth,RecentPage)):forward?deltaWidth:512;
                // A short gap after a new tip only needs one standard public window.
                if(repair && ledger.windows.Count>1 && ledger.first-ledger.windows[ledger.windows.Count-2].end<=5001)width=Math.Min(width,5000);
                if(!unread)SyncText(forward?"Checking new blocks via Nym…":full && repair?"Syncing through Nym, "+Math.Max(0,ledger.first-TokenStart).ToString("N0")+" older blocks left":repair?"Newest blocks checked. Looking further back, "+ledger.Missing().ToString("N0")+" blocks left…":"Checking private activity…");
                var request=new {action="scan",address=account,cursor=ledger.last,previous=ledger.anchor??"",
                    older=older?ledger.first:0,latest=latest,width=width,monitor=liveInbox};
                await p.StandardInput.WriteLineAsync(codec.Serialize(request));await p.StandardInput.FlushAsync();
                var read=p.StandardOutput.ReadLineAsync();
                if(await Task.WhenAny(read,Task.Delay(140000,token))!=read){
                    if(!token.IsCancellationRequested && repair)ReduceWidth(width);
                    throw new IOException();
                }
                string result=await read;
                if(token.IsCancellationRequested || ExpireSession())return;
                var data=codec.Deserialize<Obj>(result);
                if(Environment.GetEnvironmentVariable("BLOT_QA_TIMING")=="1" && data.ContainsKey("timing")){
                    Console.WriteLine(codec.Serialize(new {action="scan",width=width,repair=repair,ms=data["ms"],events=data["timing"]}));Console.Out.Flush();
                }
                string failure=Str(data,"failure");
                if(failure=="reorg"){
                    // An inconsistent tip invalidates the cached coverage. Keep
                    // the lower bound so a fresh window can rebuild the span.
                    var reset=new Ledger{account=account,rows=new List<Obj>(),windows=new List<BlockWindow>(),
                        restartAt=ledger.restartAt??ledger.floor};
                    SaveLedger(reset);
                    ForgetBalance();unread=false;
                    SyncText("History changed. Load Latest to check again.");
                    StopWatch();scanAt=liveTime.Elapsed.TotalSeconds+30;
                    if(redraw!=null)redraw();return;
                }
                if(failure=="conflict"){
                    StopWatch();scanAt=liveTime.Elapsed.TotalSeconds+90;
                    SyncText("Sources disagree. This page was not saved.");return;
                }
                if(failure=="throttled"){
                    int seconds=Math.Max(90,Convert.ToInt32(data["retrySeconds"]));
                    if(full && !waited && seconds<=120){
                        waited=true;
                        SyncText("Provider busy. Retrying in "+seconds+" seconds…");
                        await Task.Delay(seconds*1000,token);
                        continue;
                    }
                    StopWatch();scanAt=liveTime.Elapsed.TotalSeconds+seconds;
                    SyncText("Provider busy. Progress saved. Try again later.");return;
                }
                if(latest && !again && failure=="network"){again=true;continue;}
                if(forward && width>625 && (failure=="network" || failure=="range")){
                    deltaWidth=width/2;
                    continue;
                }
                if(failure!="" && repair && width>625 && (failure=="network" || failure=="unverified" || failure=="range")){
                    ReduceWidth(width);
                    continue;
                }
                var found=(Obj)data["answer"];
                long low=Convert.ToInt64(found["from"]),high=Convert.ToInt64(found["to"]),top=Convert.ToInt64(found["top"]);
                bool unchanged=found.ContainsKey("unchanged") && Convert.ToBoolean(found["unchanged"]);
                if(unchanged){
                    var sources=(System.Collections.IList)found["sources"];
                    if(!forward || low!=ledger.last || high!=low || top!=high || Str(found,"anchor")!=ledger.anchor ||
                        ((System.Collections.IList)found["rows"]).Count!=0 || sources.Count!=2 || (string)sources[0]!="bnb" ||
                        ((string)sources[1]!="publicnode" && (string)sources[1]!="pinax"))throw new InvalidDataException();
                    if(ledger.snapshotThrough!=0 && !ledger.liveChecked){
                        ledger.liveChecked=true;
                        SaveLedger(ledger);
                    }
                    more=false;
                    if(ledger.Missing()==0 || automatic)break;
                    older=true;
                    continue;
                }
                long expected=older?Math.Max(repair?TokenStart:0,ledger.first-width):forward?ledger.last+1:Math.Max(0,top-511);
                if(low!=expected || (!older && high!=Math.Min(top,low+width-1)) || high>top || (latest && high!=top))throw new InvalidDataException();
                if(repair && (string)((System.Collections.IList)found["sources"])[1]!="pinax")throw new InvalidDataException();
                var previous=new HashSet<string>(ledger.rows.Select(x=>Str(x,"hash")+"/"+x["index"]));
                bool established=ledger.last>0;
                if(repair && width==repairWidth){
                    long elapsed=Convert.ToInt64(data["ms"]);
                    if(elapsed>25000 && width>625)repairWidth=width/2;
                    else if(elapsed<9000 && width*2<=(full?widest:Math.Min(widest,RecentPage)))repairWidth=width*2;
                    ledger.batchWidth=repairWidth;
                }
                UpdateInbox(found,older,latest);
                if(!older){
                    more=ledger.last<top;
                    var added=ledger.rows.Where(x=>!previous.Contains(Str(x,"hash")+"/"+x["index"])).ToList();
                    if(established && added.Count>0){
                        ForgetBalance();
                        if(revealBalance!=null)Conceal();
                        if(!latest && added.Any(x=>Str(x,"to")==account && Str(x,"from")!=account)){
                            unread=true;
                            refreshPending=liveInbox && autoBalance;
                            SyncText("New activity. Check the amount in Activity.");
                        }
                    }
                }else backPages++;
                if(redraw!=null)redraw();
                if(automatic && (more || backPages>0))break;
                if(!more && ledger.Missing()==0 && (!full || ledger.first<=TokenStart)){
                    if(!refreshAtEnd)break;
                    refreshAtEnd=false;older=false;latest=true;
                    continue;
                }
                older=!more;latest=false;
                await Task.Delay(150,token);
            }while(true);
            if(!unread)SyncText(more?"Catching up…":liveInbox?"Watching for payments via Nym":"Activity checked.");
            scanAt=liveTime.Elapsed.TotalSeconds+(more || ledger.Missing()>0?1.5:20);
            if(!liveInbox)StopWatch();
        }catch{
            if(!token.IsCancellationRequested){
                StopWatch();scanAt=liveTime.Elapsed.TotalSeconds+30;
                SyncText(liveInbox?"Activity unavailable. Retrying through Nym…":"Sync interrupted. Saved progress is safe. Try again.");
            }
        }finally{
            if(preview!=null && ledger!=null && ledger.last==0 && preview.account==account && !File.Exists(VerifiedPath()))ledger=preview;
            if(watching==current)scanning=false;
            if(!scanning && ledger!=null && redraw!=null)redraw();
        }
    }
    void WatchInbox(bool detailed,Panel parent=null){
        var panel=new StackPanel();
        var line=Text("",14,Ink);NameControl(line,"syncState");
        var items=new StackPanel();
        var controls=new WrapPanel();var deeper=new WrapPanel{Margin=new Thickness(0,14,0,0)};
        if(!detailed){panel.Children.Add(line);panel.Children.Add(controls);}
        if(parent!=null)parent.Children.Add(panel);else Add(panel);
        try{if(detailed)LoadInbox();}catch{line.Text="Saved history unavailable. Check your Windows profile.";return;}
        var filters=new WrapPanel();
        var range=Text("",14,Grey);NameControl(range,"coverage");range.Margin=new Thickness(0,14,0,0);
        var search=detailed?Field("historySearch","Find a name, address, block or transaction ID","",panel):null;
        if(detailed){
            // Payments first. How far the history has been checked comes after them.
            panel.Children.Add(Between(filters,controls));panel.Children.Add(line);panel.Children.Add(items);panel.Children.Add(deeper);panel.Children.Add(range);
        }
        int shown=5,direction=0;
        Button all=null,earlier=null,more=null,fill=null,pause=null,jump=null,refresh=null;
        Action draw=()=>{
            if(!detailed)return;
            items.Children.Clear();
            int i=0;
            string query=search.Text.Trim();
            var matches=ledger.rows.Where(x=>{
                bool received=Str(x,"to")==account;
                if(direction!=0 && direction!=(received?1:2))return false;
                string peer=Str(x,received?"from":"to");
                return (ContactName(peer)+" "+peer+" "+Str(x,"hash")+" "+x["block"]).IndexOf(query,StringComparison.OrdinalIgnoreCase)>=0;
            }).ToList();
            long missing=ledger.Missing();
            range.Text=matches.Count+" saved, "+(ledger.snapshotThrough!=0?
                "Snapshot"+(ledger.liveChecked?" + live":", offline")+", up to block "+ledger.last+(missing>0?", "+missing.ToString("N0")+" blocks left to check":""):ledger.last==0?(ledger.restartAt.HasValue?"Recheck saved history with Latest":"Load Latest to start"):missing>0?
                missing.ToString("N0")+" blocks missing":(ledger.first<=TokenStart?"Full":"Checked")+", 2 sources, blocks "+ledger.floor+" – "+ledger.last);
            fill.Visibility=!scanning && missing>0?Visibility.Visible:Visibility.Collapsed;
            pause.Visibility=scanning?Visibility.Visible:Visibility.Collapsed;
            all.IsEnabled=jump.IsEnabled=refresh.IsEnabled=earlier.IsEnabled=!scanning;
            foreach(var row in matches.Take(shown)){
                var record=row;
                bool incoming=Str(row,"to")==account;
                string peer=Str(record,incoming?"from":"to"),name=ContactName(peer);
                if(name.Length>20)name=name.Substring(0,19)+"…";
                var label=(incoming?"From ":"To ")+(name==""?Short(peer):name);
                string when=(incoming?"Received":"Sent")+" in block "+record["block"];
                items.Children.Add(Ruled(RowButton("event"+i++,label+". "+when,Entry(incoming?"\uE74B":"\uE74A",label,when,Blot(22)),()=>EventPage(record))));
            }
            if(matches.Count==0){
                var none=Label(ledger.rows.Count==0?"No payments found yet. Refresh to check through Nym.":"No matching payments.",15,Ink,false);
                none.Margin=new Thickness(0,10,0,4);items.Children.Add(none);
            }
            more.Visibility=matches.Count>shown?Visibility.Visible:Visibility.Collapsed;
            earlier.Visibility=ledger.first>TokenStart && missing==0?Visibility.Visible:Visibility.Collapsed;
        };
        redraw=draw;syncLine=line;
        Func<string,string,Action,Button> small=(id,title,act)=>{
            var b=ButtonFor(id,title,act);b.MinHeight=36;b.Padding=new Thickness(14,5,14,6);b.Margin=new Thickness(0,0,8,8);
            (id=="watch" || id=="sync" || id=="pauseSync"?controls:deeper).Children.Add(b);return b;
        };
        Button toggle=null;
        Action update=()=>{
            var caption=liveInbox?"Pause updates":"Watch for payments";
            ((TextBlock)((Panel)toggle.Content).Children[0]).Text=caption;
            System.Windows.Automation.AutomationProperties.SetName(toggle,caption);
        };
        toggle=small("watch","Watch for payments",()=>{
            if(SaveOptions(autoConnect,!liveInbox))update();
        });
        if(detailed){
            jump=small("latestBlocks","Latest",()=>{if(scanning){Notice("Wait for this check to finish.");return;}unread=false;Scan(false,true);});jump.ToolTip="Check the newest blocks, then fill missing history.";
            refresh=small("sync","Refresh",()=>Scan(false));
            all=small("syncAll","Sync all",()=>{unread=false;Scan(false,true,false,true);});
            all.ToolTip="Independently scan every block without the bundled snapshot. This can take hours. Stop and resume anytime.";
            refresh.ToolTip="Check the saved block and fetch only new transfers via Nym.";
            fill=small("repair","Fill gaps",()=>Scan(true));
            pause=small("pauseSync","Stop sync",()=>{if(liveInbox){if(SaveOptions(autoConnect,false))update();}else PauseHistory();draw();});
            var tabs=new List<Button>();
            foreach(string title in new[]{"All","Received","Sent"}){
                int index=tabs.Count;
                var tab=ButtonFor("filter"+title,title,()=>{
                    direction=index;shown=5;
                    for(int j=0;j<tabs.Count;j++)tabs[j].IsEnabled=j!=index;
                    draw();
                });
                tab.Padding=new Thickness(14,5,14,6);tab.MinHeight=36;tab.Margin=new Thickness(0,0,8,8);tab.IsEnabled=index!=0;
                filters.Children.Add(tab);tabs.Add(tab);
            }
            search.TextChanged+=delegate{shown=5;draw();};
            earlier=small("earlier","Earlier blocks",()=>Scan(true));
            more=small("more","More",()=>{shown+=10;draw();});
        }
        update();draw();
        line.Text=syncMessage!=""?syncMessage:liveInbox?"Starting private checks…":
            detailed?"Amounts stay under ink until you open a payment.":"The wallet can watch for new payments while it is unlocked.";
    }
    void EventPage(Obj row){
        unread=false;syncMessage="";ForgetBalance();
        Go("activity");StartPage("","");
        var left=PaymentPane(Str(row,"to")==account?"Payment received":"Payment sent");
        StackPanel inside;
        left.Children.Add(Pairing(Str(row,"to"),"","",out inside,Convert.ToString(row["block"]),Str(row,"from")));
        var amount=Heavy(Muted,44);amount.TextWrapping=TextWrapping.NoWrap;NameControl(amount,"eventAmount");privateFields.Add(amount);
        inside.Children.Add(new Viewbox{Child=Hushed(amount),Height=60,Stretch=Stretch.Uniform,StretchDirection=StretchDirection.DownOnly,HorizontalAlignment=HorizontalAlignment.Left});
        inside.Children.Add(Label("cUSDCMock",15,Ink));
        var timer=PrivacyTimer();timer.Margin=new Thickness(0,8,0,0);inside.Children.Add(timer);
        var right=new StackPanel{Margin=new Thickness(0,64,0,0)};
        PaymentFact(right,"fromEvent","From",Str(row,"from"));
        PaymentFact(right,"toEvent","To",Str(row,"to"));
        PaymentFact(right,"eventHash","Transaction ID",Str(row,"hash"));
        Button verify=null,hide=null;
        hide=ButtonFor("hide","Hide amount",Conceal);
        hide.Visibility=Visibility.Collapsed;
        verify=ButtonFor("verifyEvent","Decrypt and verify",async()=>await Pay("detail",new Obj{{"event",row}},r=>{
            if(Str(r,"hash")!=Str(row,"hash") || Str(r,"from")!=Str(row,"from") || Str(r,"to")!=Str(row,"to") || Str(r,"handle")!=Str(row,"handle")){Notice("Payment changed. Refresh activity.",true);return;}
            amount.Text=Str(r,"actual")=="0"?"0":Amount(r["actual"]);
            if(Str(r,"actual")=="0")Notice("No tokens moved in this payment.",true);
            verify.Visibility=Visibility.Collapsed;hide.Visibility=Visibility.Visible;
            ShowTemporarily(timer,()=>{amount.Text=Muted;hide.Visibility=Visibility.Collapsed;verify.Visibility=Visibility.Visible;});
        }),true);
        var buttons=new WrapPanel{Margin=new Thickness(0,18,0,0)};
        buttons.Children.Add(verify);buttons.Children.Add(hide);left.Children.Add(buttons);
        string peer=Str(row,Str(row,"to")==account?"from":"to");
        right.Children.Add(Small(ButtonFor("showProof","Show this to someone",()=>ProofPage(row)),ButtonFor("eventContact",ContactName(peer)==""?"Save contact":"Contacts",()=>Contacts(peer,"",()=>EventPage(row))),ButtonFor("back","Activity",Activity)));
        Add(Columns(left,right,1.2));
    }
    void ActivatePage(){
        StartPage("Activate your wallet","One public transaction on BSC Testnet lets you check private amounts before your first send.");
        Add(PrivacyPreview("activate"));
        Row("deployAddress","Your existing address",account);
        var info=Text("Checking gas balance and activation fee…",14,Ink);
        Add(info);
        Note("Maximum 0.000076 tBNB from this wallet. The fee is public. No tokens move.");
        bool ready=false;
        int origin=view;
        Dispatcher.BeginInvoke(new Action(async ()=>{
            if(origin!=view || account=="")return;
            await Pay("fees",new Obj{{"activation",true}},r=>{
                if(origin!=view)return;
                ready=Convert.ToDecimal(r["feeBalance"])>=Convert.ToDecimal(r["feeCap"]);
                info.Text="Available   "+Fee(r["feeBalance"])+".  Estimated fee   "+Fee(r["feeEstimate"]);
                if(!ready)Notice("Add test BNB before activation.",true);
            });
            if(view==origin && !ready && info.Text.StartsWith("Checking"))info.Text="Estimate unavailable. Check Network fees before retrying.";
        }));
        var password=Password("activationPassword","Wallet password",page);
        var consent=Tick("activateConsent","I approve this one-time step and its fee.");
        paymentApproval=consent;Add(consent);
        Add(PaymentActions(ButtonFor("activate","Activate wallet",async()=>{
            if(!ready){Notice("Check your balance and estimate in Network fees.",true);return;}
            if(!IsActive || busy || consent.IsChecked!=true || !HasPassword(password)){
                Notice("Enter your password and approve activation.",true);return;
            }
            consent.IsChecked=false;
            var pw=password.Password;password.Clear();
            await Pay("activate",new Obj{{"confirmed",true}},r=>{
                Account();
                NotifyAfterActivity(r.ContainsKey("fee")?"Wallet activated. Your wallet paid "+Fee(r["fee"])+". Select Show balance.":"Already active. Select Show balance.");
            },false,pw);
        },true),ButtonFor("back","Cancel",Account)));
    }
}
