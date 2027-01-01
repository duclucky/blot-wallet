using System;
using System.Collections.Generic;
using System.IO;
using System.Diagnostics;
using System.Threading.Tasks;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Media;
using System.Windows.Automation;
using System.Windows.Automation.Peers;
using System.Windows.Input;
using System.Windows.Threading;
using System.Web.Script.Serialization;
using System.Globalization;
using System.Text;
using System.Security.Cryptography;
using Microsoft.Win32;
using Obj=System.Collections.Generic.Dictionary<string,object>;
[assembly:System.Reflection.AssemblyVersion("0.18.4.0")]
[assembly:System.Reflection.AssemblyTitle("Blot")]
sealed partial class Wallet:Window {
 const string IndexDigest="INDEX_DIGEST";
 const string CoreDigest="CORE_DIGEST";
 const string Unit=" cUSDCMock";
 sealed class LivePage:StackPanel {
    protected override AutomationPeer OnCreateAutomationPeer(){return new FrameworkElementAutomationPeer(this);}
    protected override void OnVisualChildrenChanged(DependencyObject added, DependencyObject removed){
        base.OnVisualChildrenChanged(added,removed);
        var peer=UIElementAutomationPeer.FromElement(this);
        if(peer!=null) peer.InvalidatePeer();
    }
 }
 readonly LivePage page=new LivePage(), rail=new LivePage();
 readonly TextBlock status=new TextBlock(), stamp=new TextBlock();
 readonly JavaScriptSerializer codec=new JavaScriptSerializer();
 readonly DispatcherTimer clock=new DispatcherTimer(DispatcherPriority.Normal){ Interval=TimeSpan.FromMilliseconds(150) };
 Stopwatch session=new Stopwatch();
 readonly Stopwatch duration=new Stopwatch();
 string account="",file="",lastRoute="Local only",progress="";
 Obj identity;
 Process core;
 Button lockButton;
 bool busy;
 int epoch;
 static Brush ColorOf(string value){return (Brush)new BrushConverter().ConvertFromString(value);}
 static void NameControl(FrameworkElement target,string id){AutomationProperties.SetAutomationId(target,id);}
 static TextBlock Text(string value,double size,string color,bool bold=false){
    return new TextBlock{Text=value,TextWrapping=TextWrapping.Wrap,FontSize=size,Foreground=ColorOf(color),
       FontWeight=bold?FontWeights.SemiBold:FontWeights.Normal,Margin=new Thickness(0,0,0,9)};
 }
 static Border Box(UIElement element,string background,double padding=14){
    return new Border{Background=ColorOf(background),CornerRadius=new CornerRadius(6),Padding=new Thickness(padding),
        Child=element,Margin=new Thickness(0,0,0,10)};
 }
 void Add(UIElement item){page.Children.Add(item);}
 void Act(string id,string text,Action action,bool primary=false){Add(ButtonFor(id,text,action,primary));}
 void Note(string text){Add(Text(text,14,Grey));}
 void Notice(string text,bool bad=false){
    statusFrame.Visibility=text==""?Visibility.Collapsed:Visibility.Visible;status.Text=text;
    status.Foreground=ColorOf(bad?Paper:Ink);
    statusFrame.Background=ColorOf(bad?Alarm:Hush);
 }
 TextBox Field(string id,string label,string value="",Panel parent=null){
    var group=parent??page;
    group.Children.Add(Text(label,14,Navy,true));
    var x=new TextBox{Text=value,MinHeight=46,VerticalContentAlignment=VerticalAlignment.Center,FontSize=16,
        Padding=new Thickness(11,4,11,4),BorderBrush=ColorOf(Edge),BorderThickness=new Thickness(2),Foreground=ColorOf(Ink),CaretBrush=ColorOf(Ink),Background=ColorOf(Paper),SelectionBrush=ColorOf(Action1),SelectionOpacity=0.3,Margin=new Thickness(0,0,0,11)};
    var frame=new FrameworkElementFactory(typeof(Border));
    frame.SetValue(Border.CornerRadiusProperty,new CornerRadius(6));frame.SetValue(Border.BackgroundProperty,ColorOf(Paper));frame.SetValue(Border.BorderThicknessProperty,new Thickness(2));
    frame.SetValue(Border.BorderBrushProperty,new TemplateBindingExtension(Control.BorderBrushProperty));
    var host=new FrameworkElementFactory(typeof(ScrollViewer),"PART_ContentHost");frame.AppendChild(host);
    x.Template=new ControlTemplate(x.GetType()){VisualTree=frame};
    x.GotKeyboardFocus+=delegate{x.BorderBrush=ColorOf(Action1);};x.LostKeyboardFocus+=delegate{x.BorderBrush=ColorOf(Edge);};
    NameControl(x,id);AutomationProperties.SetName(x,label);group.Children.Add(x);return x;
 }
 PasswordBox Password(string id,string label,Panel parent=null){
    var group=parent??page;
    group.Children.Add(Text(label,14,Navy,true));
    var x=new PasswordBox{MinHeight=46,VerticalContentAlignment=VerticalAlignment.Center,FontSize=16,MaxLength=512,
        Padding=new Thickness(11,4,11,4),BorderBrush=ColorOf(Edge),BorderThickness=new Thickness(2),Foreground=ColorOf(Ink),CaretBrush=ColorOf(Ink),Background=ColorOf(Paper),SelectionBrush=ColorOf(Action1),SelectionOpacity=0.3,Margin=new Thickness(0,0,0,11)};
    var frame=new FrameworkElementFactory(typeof(Border));
    frame.SetValue(Border.CornerRadiusProperty,new CornerRadius(6));frame.SetValue(Border.BackgroundProperty,ColorOf(Paper));frame.SetValue(Border.BorderThicknessProperty,new Thickness(2));
    frame.SetValue(Border.BorderBrushProperty,new TemplateBindingExtension(Control.BorderBrushProperty));
    var host=new FrameworkElementFactory(typeof(ScrollViewer),"PART_ContentHost");frame.AppendChild(host);
    x.Template=new ControlTemplate(x.GetType()){VisualTree=frame};
    x.GotKeyboardFocus+=delegate{x.BorderBrush=ColorOf(Action1);};x.LostKeyboardFocus+=delegate{x.BorderBrush=ColorOf(Edge);};
    NameControl(x,id);AutomationProperties.SetName(x,label);passwords.Add(x);group.Children.Add(x);return x;
 }
 TextBlock Row(string id,string label,string value){
    var panel=new StackPanel();panel.Children.Add(Text(label,12,Grey,true));
    var val=Text(value,14,Navy,true);val.FontFamily=new FontFamily("Consolas");val.Margin=new Thickness(0);
    NameControl(val,id);panel.Children.Add(val);Add(Box(panel,Light,12));return val;
 }
 void StopCore(){
    epoch++;var p=core;core=null;busy=false;page.IsEnabled=true;
    if(p!=null){try{p.StandardInput.Close();}catch(IOException){}catch(InvalidOperationException){}p.Dispose();}
 }
 void Lock(){
    ClearStop();StopWatch();ClearInbox();
    StopCore();account="";file="";identity=null;revealBalance=null;session.Reset();lastRoute="Local only";Home();Refresh();
 }
 void EnsureCore(){
    if(core!=null && !core.HasExited)return;
    core=LaunchCore("");
 }
 Process LaunchCore(string args){
    string path=Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"blot-core.exe");
    using(var sha=SHA256.Create())
    using(var stream=File.OpenRead(path)){
        if(BitConverter.ToString(sha.ComputeHash(stream)).Replace("-","")!=CoreDigest)throw new IOException();
        var start=new ProcessStartInfo(path){UseShellExecute=false,CreateNoWindow=true,RedirectStandardInput=true,
            RedirectStandardOutput=true,StandardOutputEncoding=new UTF8Encoding(false),WorkingDirectory=AppDomain.CurrentDomain.BaseDirectory};
        start.EnvironmentVariables.Clear();
        foreach(string key in new[]{"SystemRoot","TEMP","TMP","LOCALAPPDATA"})
            start.EnvironmentVariables[key]=Environment.GetEnvironmentVariable(key);
        start.Arguments=args;
        return Process.Start(start);
    }
 }
 static string Str(Obj o,string key){return o.ContainsKey(key)?Convert.ToString(o[key],CultureInfo.InvariantCulture):"";}
 async Task Call(object request,string label,Action<object> done,bool uncertain=false){
    if(busy || ExpireSession())return;
    int start=epoch;
    busy=true;duration.Restart();progress=label;page.IsEnabled=false;Notice("");Refresh();

    try{
        if(passive!=null && !passive.IsCompleted){
            await passive;
            if(start!=epoch || ExpireSession())return;
        }
        EnsureCore();
        var proc=core;
        byte[] bytes=Encoding.UTF8.GetBytes(codec.Serialize(request)+"\n");
        try{await proc.StandardInput.BaseStream.WriteAsync(bytes,0,bytes.Length);await proc.StandardInput.BaseStream.FlushAsync();}
        finally{Array.Clear(bytes,0,bytes.Length);}
        var response=await proc.StandardOutput.ReadLineAsync();
        if(start!=epoch || ExpireSession())return;
        if(response==null)throw new IOException();
        var envelope=codec.Deserialize<Obj>(response);
        if(envelope.ContainsKey("error")){
            if(uncertain && Str(envelope,"error")=="Incorrect current password."){
                Notice("Incorrect password. Nothing was sent.",true);return;
            }
            if(uncertain){UncertainPayment();return;}
            Notice(Str(envelope,"error"),true);return;
        }
        done(envelope["ok"]);
    }catch(Exception){
        if(epoch==start){Lock();Notice("Wallet service unavailable. Reopen the wallet and check the latest transfer before sending.",true);}
    }finally{
        if(epoch==start){busy=false;page.IsEnabled=true;duration.Stop();Refresh();}
    }
 }
 static string ErrorText(string key){
    switch(key){
     case "inactive":return "Activate your wallet first. Then your balance can be checked.";
     case "assetPending":return "Check the pending receipt under Assets before sending again.";
     case "registry":return "The token contract is paused or has changed. Conversion stopped.";
     case "allowance":return "An earlier token approval is still open. Conversion stopped.";
     case "gasReserve":return "Add more tBNB to cover the fee limit for all steps.";
     case "closedRequest":return "Request unavailable or already paid. Check the public balance.";
     case "zeroBurn":return "No tokens were burned. No payout is due.";
     case "empty":case "funds":return "Insufficient funds after reserving the fee.";
     case "recipient":return "Enter a different, valid BSC address.";
     case "amount":return "Enter a positive amount with up to six decimal places.";
     case "sponsor":return "Insufficient tBNB. Open Settings, Network fees to see how much to add.";
     case "credit":return "Your fee credit does not cover the withdrawal reserve.";
     case "creditPending":return "Check the pending withdrawal in Network fees first.";
     case "statement":return "Totals and minimums are not open on BSC Testnet yet. You can show one payment now.";
     case "bundler":return "The delivery service is unavailable. Check Activity before trying again.";
     case "gas":return "Current network fees exceed the limit. Please try again later.";
     case "expired":case "changed":return "Transfer changed or expired. Review again.";
     case "pending":return "An earlier transfer is pending. Check latest transfer.";
     case "unknown":return "No confirmed receipt available. Do not repeat a pending payment.";
     case "cancelled":return "This payment was cancelled. No tokens moved.";
     case "superseded":return "Another device used this wallet first. This payment was not sent.";
     case "rejected":return "This payment would fail, so nothing was sent. Check the recipient and amount.";
     case "reverted":return "Transaction reverted. Check the receipt and fee.";
     default:return "Could not verify this request through Nym. No direct fallback.";
    }
 }
 async Task Pay(string action,Obj req,Action<Obj> done,bool uncertain=false,string currentPassword=null,Action<string> rejected=null){
    if(busy || ExpireSession() || account=="")return;
    if(action=="assetReview" || action=="proveReview" || action=="assetSend" || action=="submit" || action=="withdraw" || action=="review" || action=="balance")ForgetBalance();
    int requestedAt=privacyEpoch;
    // The core starts a new lease only after authentication. Never extend the
    // visible session on a rejected password or while the request is pending.
    var started=Stopwatch.StartNew();
    req["address"]=account;req["action"]=action;
    await Call(new {cmd="payment",req=req,currentPassword=currentPassword},action=="assetReview"&&Str(req,"kind")=="finalize"?"Checking payout and Zama proof":StepLabel(action),v=>{
        if(action!="autoProof" && action!="autoFinish")session=started;
        var r=(Obj)v;if(action!="assetLog")lastRoute=r.ContainsKey("failure")?"Network check failed":"Connected through Nym";
        // Optional local QA pipe. Never serialize the answer, request or wallet identity.
        if(Environment.GetEnvironmentVariable("BLOT_QA_TIMING")=="1" && r.ContainsKey("timing")){
            try{
                Console.WriteLine(codec.Serialize(new {action=action,ms=duration.ElapsedMilliseconds,events=r["timing"]}));
                Console.Out.Flush();
            }catch(IOException){}
        }
        if(r.ContainsKey("failure")){
            var reason=Str(r,"failure");
            if(reason=="rejected" || reason=="cancelled" || reason=="superseded"){Account();NotifyAfterActivity(ErrorText(reason));return;}
            if(rejected!=null){rejected(reason);return;}
            if(reason=="inactive" && (action=="balance" || action=="detail" || action=="review" || action=="proveReview")){ActivatePage();return;}
            if(action=="activate"){Notice(reason=="sponsor"?"Activation requires 0.000076 tBNB available. Check Network fees.":"Activation not verified. Check status in Settings before trying again.",true);return;}
            if(action=="checkCredit" || action=="withdraw"){
                if(action=="withdraw")CreditPending();else Notice("No verified withdrawal yet. Check Network fees later.",true);
                return;
            }
            if(action=="assetSend" || action=="assetCheck"){
                Assets();Notice("Check History & pending before trying again. "+ErrorText(reason),true);return;
            }
            if(action=="assetReview" && reason=="amount"){Notice("Check the amount and decimal places.",true);return;}
            if(uncertain || reason=="pending"){UncertainPayment();Notice(ErrorText(reason),true);return;}
            Notice(ErrorText(reason),true);return;
        }
        if((action=="balance" || action=="verify" || action=="detail") && !MayReveal(requestedAt)){
            Notice("Amounts stayed hidden because you left the window. Reveal again when ready.");return;
        }
        done((Obj)r["answer"]);
    },uncertain);
 }

 void Access(string task){
    bool backup=task=="backup",words=task=="words",save=task=="new"||backup||words;
    Go(backup?"security":"");StartPage("","");
    var files=PaymentPane(words?"Recover with words":task=="new"?"Create a wallet":backup?"Back up wallet":task=="restore"?"Restore wallet":"Open a wallet");
    files.Children.Add(Text(words?"Choose a new file first. Use only the 24 English words from Blot.":save?"Choose a new .qwallet file on a local drive. Existing files cannot be replaced.":
        task=="restore"?"Open an encrypted backup with its backup password. The original file stays untouched.":
        "Choose your encrypted .qwallet file on a local drive.",15,Ink));
    var path=Field("path",save?"Save as":"Wallet file",save?"":file,files);
    files.Children.Remove(path);
    var browse=ButtonFor("browse","Browse",()=>{
        FileDialog picker;
        if(save)picker=new SaveFileDialog{FileName=task=="backup"?"Blot-Recovery.qwallet":"My-Blot.qwallet",OverwritePrompt=false};
        else picker=new OpenFileDialog{CheckFileExists=true,Multiselect=false};
        picker.Filter="Encrypted wallet|*.qwallet";picker.DefaultExt=".qwallet";
        if(picker.ShowDialog(this)==true){
            if(save && File.Exists(picker.FileName)){Notice("Choose a new file name. Existing files stay untouched.",true);return;}
            path.Text=picker.FileName;
        }
    });
    browse.Margin=new Thickness(10,0,0,11);files.Children.Add(Between(path,browse));
    StackPanel known;
    var current=backup?Password("current","Current wallet password",files):null;
    var phrase=words?Password("phrase","24 words in order, separated by spaces",files):null;
    string expected="";
    if(words){
        var address=Mono("",13);NameControl(address,"previewAddress");
        phrase.PasswordChanged+=delegate{address.Text="";expected="";};
        var preview=ButtonFor("preview","Check address",async()=>{
            if(!IsActive || !HasPassword(phrase)){Notice("Enter the 24 words first.",true);return;}
            var stamp=privacyEpoch;
            await Call(new{cmd="phrase_address",phrase=phrase.Password},"Checking recovery words",v=>{
                if(!IsActive || stamp!=privacyEpoch || !HasPassword(phrase))return;
                expected=(string)v;address.Text=expected;
                Notice("Check the wallet address before saving.");
            });
        });
        address.Margin=new Thickness(0,0,0,12);
        files.Children.Add(Small(preview));files.Children.Add(address);
    }
    var form=files;
    var first=new StackPanel();var second=new StackPanel();
    form.Children.Add(save?(UIElement)Side(first,second):first);
    var pw=Password("password",backup?"New backup password":task=="restore"?"Backup password":"Password",first);
    var repeat=save?Password("repeat","Confirm password",second):null;
    var guide=Slip("fileNote",words?"Before you save":save?"Keep these apart":"Stays on this PC",false,out known);
    foreach(var line in words?new[]{"Check the address before you save. It must match your old wallet.","Set a new password of at least 12 characters.","Your original file and passwords do not change."}:
        save?new[]{"Use at least 12 characters.","You need both the file and its password to open the wallet.","Store the password somewhere else than the file."}:
        new[]{"Your file and password never leave this computer.","Switching to another window clears the password."}){
        var row=Text(line,15,Ink);row.Margin=new Thickness(0,0,0,10);known.Children.Add(row);
    }
    guide.Margin=new Thickness(0,64,0,0);
    path.TextChanged+=delegate{ClearCredentials();Notice("");};
    foreach(var entry in passwords)entry.PasswordChanged+=delegate{Notice("");};
    var unlock=ButtonFor("unlock",save?"Save encrypted file":"Unlock wallet",async ()=>{
        if(!IsActive || busy)return;
        if(!path.Text.Trim().EndsWith(".qwallet",StringComparison.OrdinalIgnoreCase)){Notice("Choose a local .qwallet file.",true);path.Focus();return;}
        if(current!=null && !HasPassword(current)){Notice("Enter the current wallet password.",true);current.Focus();return;}
        if(words && (expected=="" || !HasPassword(phrase))){Notice("Check the address before saving.",true);return;}
        if(!HasPassword(pw)){Notice("Enter your password.",true);pw.Focus();return;}
        if(save && pw.Password!=repeat.Password){repeat.Clear();Notice("Passwords do not match. Confirm the password again.",true);repeat.Focus();return;}
        string selectedFile=path.Text.Trim();
        int startedAt=privacyEpoch;
        var req=new {cmd=words?"restore_words":task=="restore"?"open":task,file=selectedFile,password=pw.Password,
            currentPassword=current==null?null:current.Password,phrase=words?phrase.Password:null,expected=expected};
        ClearCredentials();
        await Call(req,"Checking local keys",answer=>{
            if(backup){Account();NotifyAfterActivity("Backup saved and verified.");return;}
            if(startedAt!=privacyEpoch || !IsActive){
                Lock();Notice(save?"Wallet created and locked. Open the saved file to continue.":"Wallet stayed locked while you were away.");return;
            }
            identity=(Obj)answer;account=Str(identity,"address");file=selectedFile;
            session.Restart();StartPrivateSession();Account();if(task=="new")NotifyAfterActivity("Wallet created. Save your 24 words in Settings.");else if(task=="restore")NotifyAfterActivity("Backup opened. Save a new copy in Settings.");
            else if(words)NotifyAfterActivity("Wallet recovered. Your original file and passwords have not changed.");
        });
    },true);
    form.Children.Add(PaymentActions(unlock,ButtonFor("back","Back",Back)));
    Add(Columns(files,guide,1.5));
    path.Focus();
 }
 void Copy(string text){
    try{
        Clipboard.SetText(text);Notice("Copied. Clipboard history may keep a copy.");
    }catch(System.Runtime.InteropServices.ExternalException){
        Notice("Clipboard is busy. Try copying again.",true);
    }
 }
 void Receive(){ReceivePage((System.Collections.IList)identity["qr"],"");}
 void ReceivePage(System.Collections.IList rows,string amount){
    Go("receiveTab");StartPage("","");
    // Keep the code and four-module quiet zone independent of the application theme.
    var image=new Canvas{Width=(rows.Count+8)*6,Height=(rows.Count+8)*6,Background=Brushes.White};NameControl(image,"qr");
    for(int y=0;y<rows.Count;y++)for(int x=0;x<rows.Count;x++)if(((string)rows[y])[x]=='1'){
        var bit=new System.Windows.Shapes.Rectangle{Width=6,Height=6,Fill=Brushes.Black};
        Canvas.SetLeft(bit,24+x*6);Canvas.SetTop(bit,24+y*6);image.Children.Add(bit);
    }
    Add(PaymentPane("Receive"));
    var code=new StackPanel();
    var qr=Tile(new Viewbox{Child=image,MaxWidth=300,MaxHeight=300},Paper,0);qr.HorizontalAlignment=HorizontalAlignment.Left;code.Children.Add(qr);
    var keep=Small(ButtonFor("saveQr","Save QR as PNG",()=>ExportQr(image)));keep.Margin=new Thickness(0,14,0,0);code.Children.Add(keep);
    var details=new StackPanel();
    var note=Text(amount==""?"Share this address for tBNB, USDCMock or cUSDCMock. Everyone can see it.":"Anyone with this QR can read the address and amount.",16,Ink);
    note.Margin=new Thickness(0,0,0,6);details.Children.Add(note);
    PaymentFact(details,"address","Your address",account);
    details.Children.Add(Small(ButtonFor("copy","Copy address",()=>Copy(account))));
    if(amount==""){
        details.Children.Add(new Border{Height=10});
        var field=Field("requestAmount","Amount to request, in cUSDCMock (optional)","",details);
        field.IsUndoEnabled=false;
        details.Children.Add(Small(ButtonFor("makeRequest","Create request",async()=>{
            decimal value;
            if(!ValidAmount(field.Text.Trim(),out value)){Notice("Enter a positive amount with up to six decimal places.",true);return;}
            var units=(value*1000000m).ToString("0",CultureInfo.InvariantCulture);
            int stamp=privacyEpoch;
            await Call(new{cmd="request_qr",units=units},"Creating QR",r=>{
                if(stamp==privacyEpoch)ReceivePage((System.Collections.IList)r,Amount(units));
            });
        },true)));
    }else{
        PaymentFact(details,"requested","Requested",amount+Unit);
        details.Children.Add(Small(ButtonFor("resetRequest","Address only",Receive,true)));
    }
    details.Children.Add(new Border{Height=14});
    TransferPage(Columns(code,details,0.52));
    WatchInbox(false,details);
 }
 static bool Covered(Obj r){return r.ContainsKey("sponsored") && Convert.ToBoolean(r["sponsored"]);}
 async void Gas(){
    string address=account;
    if(address==null || account=="")return;
    Go("gas");StartPage("","");
    var top=PaymentPane("Network fees");top.Children.Add(Text("Your wallet pays its own fees in tBNB. They are public and may vary.",15,Ink));Add(top);
    var left=new StackPanel();
    var balance=Heavy("Checking…",36,OnGold);
    NameControl(balance,"gasBalance");
    var heading=new StackPanel();
    heading.Children.Add(Mono("Available for fees",13,OnGold));balance.TextWrapping=TextWrapping.NoWrap;balance.Margin=new Thickness(0,6,0,0);heading.Children.Add(new Viewbox{Child=balance,Stretch=Stretch.Uniform,StretchDirection=StretchDirection.DownOnly,HorizontalAlignment=HorizontalAlignment.Left});
    var detail=new StackPanel();
    var nativeLine=FactLine(detail,"pqNative","In wallet","Checking…");
    var creditLine=FactLine(detail,"pqCredit","Fee credit","Checking…");
    var gasEstimateLine=FactLine(detail,"estimatedSend","Estimated fee","Checking…");
    FactLine(detail,"gasMax","Fee limit","0.000225 tBNB");
    var status=Text("Connecting through Nym…",14,Ink);
    status.Margin=new Thickness(0,12,0,3);NameControl(status,"gasStatus");detail.Children.Add(status);
    left.Children.Add(SummaryCard(heading,detail,true));
    var right=new StackPanel();
    PaymentFact(right,"gasAddress","Your wallet address",address);
    right.Children.Add(Text("Receive tBNB and cUSDCMock here. Unused fees stay as credit for your next payment.",14,Ink));
    right.Children.Add(PaymentActions(ButtonFor("copy","Copy address",()=>Copy(address),true),ButtonFor("back","Back",Account)));
    var withdraw=ButtonFor("reviewCredit","Withdraw fee credit",async()=>{
        if(!busy && IsActive)await Pay("creditReview",new Obj(),CreditReview);
    });
    var check=ButtonFor("checkCredit","Check withdrawal",async()=>{
        if(!busy && IsActive)await Pay("checkCredit",new Obj(),CreditReceipt);
    });
    check.Visibility=withdraw.Visibility=Visibility.Collapsed;
    right.Children.Add(withdraw);right.Children.Add(check);
    var hint=Text("",14,Ink);right.Children.Add(hint);
    Add(Columns(left,right,1.03));
    var origin=view;
    Func<Task> refresh=async()=>{
        if(busy || origin!=view)return;
        check.Visibility=withdraw.Visibility=Visibility.Collapsed;
        hint.Text="";
        balance.Text="Checking…";status.Text="Checking BSC Testnet…";
        nativeLine.Text=creditLine.Text=gasEstimateLine.Text="Checking…";
        bool loaded=false;
        await Pay("fees",new Obj(),r=>{
            if(view!=origin || Str(r,"address")!=address)return;
            nativeLine.Text=Fee(r["native"]);creditLine.Text=Fee(r["deposit"]);
            balance.Text=Fee(r["feeBalance"]);
            gasEstimateLine.Text=Fee(r["feeEstimate"]);
            bool pending=Convert.ToBoolean(r["creditPending"]);
            bool available=Convert.ToDecimal(r["availableCredit"])>0;
            if(pending)check.Visibility=Visibility.Visible;
            else if(available)withdraw.Visibility=Visibility.Visible;
            hint.Text=pending?"Pending withdrawal. Check its receipt before trying again.":
                available?Fee(r["availableCredit"])+" can return to this wallet.":
                Convert.ToDecimal(r["deposit"])>0?"Withdrawals need more than "+Fee(r["withdrawCap"])+" in fee credit.":"";
            var missing=Str(r,"required");
            status.Text=missing=="0"?"Enough for a transfer.":"Add "+Fee(missing)+" to cover the maximum.";
            loaded=true;
        });
        if(!loaded && view==origin){
            balance.Text="Unavailable";nativeLine.Text=creditLine.Text=gasEstimateLine.Text="-";status.Text="Refresh to check your balance.";
        }
    };
    left.Children.Add(new Border{Height=16});left.Children.Add(Small(ButtonFor("refreshGas","Refresh balance",async()=>await refresh())));
    await refresh();
 }
 void CreditPending(){
    Go("gas");StartPage("Check withdrawal","The network has not confirmed the result yet.");
    Note("Open Network fees to check again. Do not repeat the withdrawal.");
    Act("backFees","Open network fees",Gas,true);
 }
 void CreditReview(Obj draft){
    if(Str(draft,"sender")!=account || !IsActive)return;
    Go("gas");StartPage("","");
    var left=PaymentPane("Withdraw credit");
    var age=System.Diagnostics.Stopwatch.StartNew();
    Func<bool> stale=()=>age.Elapsed.TotalSeconds>=180 || DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()>=Convert.ToInt64(draft["expires"]);
    var rows=new StackPanel();
    FactLine(rows,"creditBefore","Fee credit",Fee(draft["deposit"]));
    FactLine(rows,"creditCap","Maximum fee",Fee(draft["cap"]));
    PaymentFact(rows,"creditRecipient","To your wallet",account);
    left.Children.Add(SummaryCard(AmountPanel("Back to your wallet",Fee(draft["withdrawn"])),rows,true));
    left.Children.Add(PrivacyPreview("credit"));
    var right=PaymentPane("Confirm");
    right.Children.Add(Text("The maximum fee is set aside first. What is left stays as fee credit, so you only lose the actual fee.",14,Ink));
    if(Convert.ToDecimal(draft["withdrawn"])<=Convert.ToDecimal(draft["cap"]))
        right.Children.Add(Text("The fee could exceed the amount returned.",14,Ink,true));
    var password=Password("creditPassword","Wallet password",right);
    var consent=Tick("creditConsent","I approve this withdrawal and fee.");
    paymentApproval=consent;right.Children.Add(consent);
    var send=ButtonFor("withdraw","Withdraw",async()=>{
        if(busy || !IsActive || consent!=paymentApproval || !consent.IsVisible)return;
        if(consent.IsChecked!=true){Notice("Approve the withdrawal first.",true);return;}
        if(!HasPassword(password)){Notice("Enter your wallet password.",true);return;}
        string pw=password.Password;password.Clear();consent.IsChecked=false;
        if(stale()){
            Notice("Review expired. Return to Network fees.",true);return;
        }
        await Pay("withdraw",new Obj{{"confirmed",true},{"review",draft}},CreditReceipt,false,pw);
    },true);
    right.Children.Add(PaymentActions(send,ButtonFor("creditCancel","Cancel",Gas)));
    TransferPage(Columns(left,right,1.05));
    expiryTick=delegate{
        if(!busy && stale()){
            left.Visibility=Visibility.Collapsed;
            expiryTick=null;password.Clear();consent.IsChecked=false;
            consent.IsEnabled=password.IsEnabled=send.IsEnabled=false;
            Notice("Review expired. Return to Network fees.",true);
        }
    };
    expiryTick();
 }
 void CreditReceipt(Obj r){
    Go("gas");StartPage("","");
    var left=PaymentPane("Credit withdrawn");var details=new StackPanel();
    FactLine(details,"creditPaid","Actual fee",Fee(r["fee"]));
    left.Children.Add(SummaryCard(AmountPanel("Returned",Fee(r["withdrawn"])),details,true));
    var right=new StackPanel();
    PaymentFact(right,"creditHash","Transaction ID",Str(r,"hash"));
    right.Children.Add(PaymentActions(ButtonFor("creditBack","View fees",Gas,true),ButtonFor("copyCredit","Copy ID",()=>Copy(Str(r,"hash")))));
    Add(Columns(left,right,1.05));
 }
 static string Amount(object raw){return (Convert.ToDecimal(raw,CultureInfo.InvariantCulture)/1000000m).ToString("0.00####",CultureInfo.InvariantCulture);}
 static string Fee(object raw){return (Convert.ToDecimal(raw,CultureInfo.InvariantCulture)/1000000000000000000m).ToString("0.0#################",CultureInfo.InvariantCulture)+" tBNB";}
 void Compose(){EditPayment("","");}
 void EditPayment(string recipientValue,string amountValue){
    Go("sendTab");StartPage("","");
    var form=PaymentPane("Send");
    var to=Field("recipient","Who are you paying? Paste their BSC Testnet address",recipientValue,form);
    to.FontFamily=new FontFamily("Consolas");
    to.MaxLength=128;
    var tools=new WrapPanel();
    var quantity=Field("amount","How much, in cUSDCMock",amountValue,form);
    quantity.IsUndoEnabled=false;quantity.FontFamily=Display;quantity.FontWeight=FontWeights.Bold;quantity.FontSize=38;quantity.MinHeight=68;
    var book=ButtonFor("contacts","Contacts",()=>{
        string original=to.Text.Trim(),draft=mask==null?quantity.Text:"";
        Contacts(original,draft,()=>EditPayment(original,draft));
    });
    var scan=ButtonFor("importQr","Import QR",ChooseQr);
    foreach(var tool in new[]{book,scan}){
        tool.MinHeight=36;tool.Padding=new Thickness(14,5,14,6);tool.Margin=new Thickness(0,0,8,14);
        tools.Children.Add(tool);
    }
    form.Children.Insert(form.Children.IndexOf(quantity)-1,tools);
    var timer=Label("Up to 6 decimals",14,Grey,false);NameControl(timer,"fillTimer");
    var max=ButtonFor("fullBalance","Use full balance",async()=>{
        if(busy || !IsActive || coverTransfer==null)return;
        var current=view;
        await Pay("balance",new Obj(),r=>{if(current==view)FillBalance(quantity,r,timer);});
    });
    max.ToolTip="Decrypt the current balance through Nym. You still need to review and confirm.";
    max.MinHeight=36;max.Padding=new Thickness(14,5,14,6);max.Margin=new Thickness(0,0,0,12);
    form.Children.Add(Between(timer,max));
    to.TextChanged+=delegate{Notice("");};
    quantity.TextChanged+=delegate{Notice("");};
    var review=ButtonFor("review","Review transfer",async()=>{
        string recipient=to.Text.Trim(),amount=quantity.Text.Trim();
        if(!System.Text.RegularExpressions.Regex.IsMatch(recipient,@"\A0x[0-9a-fA-F]{40}\z")||
          String.Equals(recipient,account,StringComparison.OrdinalIgnoreCase)||recipient=="0x"+new string('0',40)){
            Notice("Enter a valid, different BSC address.",true);to.Focus();return;
        }
        decimal parsed;
        if(!ValidAmount(amount,out parsed)){
            Notice("Enter a positive amount with up to six decimal places.",true);quantity.Focus();return;
        }
        int stamp=privacyEpoch;
        await Pay("review",new Obj{{"to",recipient},{"amount",amount}},r=>{
            ShowReview(r,stamp);
        });
    },true);
    form.Children.Add(PaymentActions(review,ButtonFor("back","Cancel",Account)));
    TransferPage(Columns(form,OutsideView(to),1.3));
    to.Focus();
 }
 void ShowReview(Obj draft,int requestedAt){
    // Review changes pages and advances privacyEpoch itself. Only a change
    // while the network request was in flight should cover the new page.
    bool left=requestedAt!=privacyEpoch;
    Review(draft);
    if(left && coverTransfer!=null)coverTransfer();
 }
 void Review(Obj draft){ReviewDetails(draft,null);}
 void ReviewDetails(Obj draft,string sourceHash){
    StartPage("","");
    string asset=Str(draft,"kind");
    bool extended=asset!="";
    var summary=PaymentPane(extended?ActionName(asset):"Review transfer");
    var details=new StackPanel();
    string receiver=Str(draft,"to");
    StackPanel inside=null;
    if(!extended){
        summary.Children.Add(Pairing(receiver,"Highest fee",Fee(draft["cap"]),out inside));
        var sum=Heavy(Amount(draft["units"]),44);sum.TextWrapping=TextWrapping.NoWrap;NameControl(sum,"value");
        inside.Children.Add(new Viewbox{Child=sum,Height=60,Stretch=Stretch.Uniform,StretchDirection=StretchDirection.DownOnly,HorizontalAlignment=HorizontalAlignment.Left});
        inside.Children.Add(Label("cUSDCMock",15,Ink));
        details.Margin=new Thickness(0,12,0,0);
    }
    string saved=ContactName(receiver);
    FactLine(details,"recipientName","Contact",receiver==account?"This wallet":saved==""?"Unsaved address":saved);
    PaymentFact(details,"payee","Recipient",receiver);
    string kind=Convert.ToBoolean(draft["active"])?"Active":"Activates on send";
    if(extended){
        FactLine(details,"fee",Automatic(draft)?"Per step limit":"Maximum fee",Fee(draft["cap"]));
        if(asset=="unshield")FactLine(details,"totalReserve","Two steps",OwnerOnly(draft)?"0.0004 tBNB max":"0.00045 tBNB max");
        if(Automatic(draft))FactLine(details,"feeEstimate",OwnerOnly(draft)?"Est. both fees":"Est. request",Fee(draft["estimate"]));
        if(Convert.ToBoolean(draft["contract"]))details.Children.Add(Text(asset=="bnb"?"Contract recipient. Sending tBNB may run code.":"Contract recipient. Check that it accepts this token.",14,Ink,true));
        string amount=asset=="bnb"?NativeAmount(draft["units"]):Amount(draft["units"])+(asset=="unshield"?(OwnerOnly(draft)?" qUSDCMock":" cUSDCMock"):asset=="fund"?" cUSDCMock":" USDCMock");
        summary.Children.Add(SummaryCard(AmountPanel(asset=="shield"?"You make private":asset=="unshield"?"You make public":asset=="finalize"||asset=="fund"?"You receive":"You send",amount,kind:kind),details,true));
    }else{
    FactLine(details,"feeBalance","Available for fees",Fee(draft["feeBalance"]));
    FactLine(details,"estimate","Estimated fee",Fee(draft["feeEstimate"]));
    FactLine(details,"afterCap","Left after the highest fee",Fee(Convert.ToDecimal(draft["feeBalance"],CultureInfo.InvariantCulture)-Convert.ToDecimal(draft["cap"],CultureInfo.InvariantCulture)));
    if(kind!="Active")FactLine(details,"kind","This wallet",kind);
    summary.Children.Add(details);
    }
    var auth=new StackPanel();
    if(extended)summary.Children.Add(PrivacyPreview(asset));
    var countdown=Mono("",14,Paper);NameControl(countdown,"reviewTimer");
    var timerTag=Tile(countdown,Ink,0);timerTag.Padding=new Thickness(9,4,9,4);
    var heading=Heavy("Confirm",26);
    var top=Between(heading,timerTag);
    top.Margin=new Thickness(0,0,0,10);auth.Children.Add(top);
    var controls=new StackPanel();
    auth.Children.Add(controls);
    if(OwnerOnly(draft)){
        var scope=Badge("Older test token qUSDCMock");
        NameControl(scope,"ownerScope");controls.Children.Add(scope);
    }
    if(Automatic(draft)&&!OwnerOnly(draft)){
        var badge=Badge("Pays out automatically");
        NameControl(badge,"pqScope");controls.Children.Add(badge);
    }
    string guidance=!extended?"Only share payment details with someone you trust. A recent conversion can reveal clues about the amount.":
        asset=="bnb"||asset=="usd"?"Check the full recipient address. Use cUSDCMock if you need to hide the transfer amount.":PrivacyText(asset,OwnerOnly(draft));
    controls.Children.Add(Text(guidance,14,Ink));
    var suffix=Field("suffix","Last 4 characters of recipient address","",controls);
    suffix.MaxLength=4;suffix.IsUndoEnabled=false;addressCheck=suffix;
    Func<bool> matches=()=>String.Equals(suffix.Text,receiver.Substring(receiver.Length-4),StringComparison.OrdinalIgnoreCase);
    var password=Password("authorize","Wallet password",controls);
    long expires=Convert.ToInt64(draft["expires"],CultureInfo.InvariantCulture);
    var age=Stopwatch.StartNew();
    int remaining=0;
    var box=Tick("consent",Automatic(draft)?(OwnerOnly(draft)?"I approve both steps and fees.":"I approve the request and payout if needed."):asset=="fund"?"I approve this step and its fee.":(asset=="shield"||asset=="unshield"||asset=="finalize")?"I approve this conversion and fee.":"I approve this transfer and fee.");
    paymentApproval=box;controls.Children.Add(box);
    box.Checked+=delegate{Notice("");};
    password.PasswordChanged+=delegate{Notice("");};
    var submit=ButtonFor("submit","Confirm and send",async()=>{
        if(busy || !IsActive || box!=paymentApproval || !box.IsVisible)return;
        if(expiryTick!=null)expiryTick();
        if(remaining<=0)return;
        if(!matches()){Notice("Check the last four characters.",true);suffix.Focus();return;}
        if(box.IsChecked!=true){Notice("Confirm the payment details first.",true);box.Focus();return;}
        if(!HasPassword(password)){Notice("Enter your wallet password.",true);password.Focus();return;}
        box.IsChecked=false;
        string confirmation=password.Password;password.Clear();
        if(extended){var operation=SubmitAsset(draft,confirmation,sourceHash);confirmation=null;await operation;return;}
        await Pay("submit",new Obj{{"confirmed",true},{"review",draft}},r=>Receipt(r,false),true,confirmation);
    },true);
    Action gate=delegate{
        submit.IsEnabled=matches() && box.IsChecked==true && HasPassword(password);
        string hint=submit.IsEnabled?(Automatic(draft)?"Confirm":extended?"Confirm":"Confirm and send"):!matches()?"Check address":!HasPassword(password)?"Enter password":"Approve details";
        ((TextBlock)((Panel)submit.Content).Children[0]).Text=hint;
        AutomationProperties.SetName(submit,hint);
    };
    suffix.TextChanged+=delegate{box.IsChecked=false;gate();};box.Checked+=delegate{gate();};box.Unchecked+=delegate{gate();};
    password.PasswordChanged+=delegate{gate();};gate();
    Action edit=delegate{
        box.IsChecked=false;
        if(extended){if(asset=="finalize"||asset=="fund")ShowAssets(OwnerOnly(draft));else AssetForm(asset,OwnerOnly(draft));return;}
        EditPayment(Str(draft,"to"),Amount(draft["units"]));
    };
    controls.Children.Add(PaymentActions(submit,ButtonFor("back",asset=="finalize"?"Finish later":asset=="fund"?"Cancel":"Edit",edit)));
    var expired=new StackPanel{Visibility=Visibility.Collapsed};
    expired.Children.Add(Text("Your password and approval were cleared. Review the address and amount again to continue.",14,Ink));
    expired.Children.Add(PaymentActions(ButtonFor("editExpired","Edit details",edit,true),ButtonFor("cancelExpired","Cancel",Account)));
    auth.Children.Add(expired);
    TransferPage(Columns(summary,auth,1.2));
    expiryTick=delegate{
        if(busy){countdown.Text="Working…";return;}
        remaining=(int)Math.Max(0,Math.Min(180-age.Elapsed.TotalSeconds,(expires-DateTimeOffset.UtcNow.ToUnixTimeMilliseconds())/1000.0));
        countdown.Text=remaining>0?"Expires in "+TimeSpan.FromSeconds(remaining).ToString(@"m\:ss"):"Expired";
        if(remaining<=0){
            suffix.Clear();password.Clear();box.IsChecked=false;password.IsEnabled=box.IsEnabled=submit.IsEnabled=false;
            expiryTick=null;
            summary.Visibility=Visibility.Collapsed;controls.Visibility=Visibility.Collapsed;expired.Visibility=Visibility.Visible;
            heading.Text="Time is up";Notice("");
        }
    };
    expiryTick();
 }
 void Receipt(Obj r,bool verified){
    if(verified && !MayReveal(privacyEpoch))verified=false;
    var hash=Str(r,"hash");
    StartPage("","");
    bool zero=verified && Str(r,"actual")=="0";
    var overview=PaymentPane(!verified?"Paid":zero?"No tokens moved":"Paid and checked");
    var details=new StackPanel{Margin=new Thickness(0,64,0,0)};
    StackPanel inside;
    overview.Children.Add(Pairing(Str(r,"to"),Covered(r)?"Your fee":Convert.ToBoolean(r["activated"])?"Activation + fee":"Fee",Covered(r)?"0 tBNB":Fee(r["fee"]),out inside,Str(r,"block")));
    PaymentFact(details,"payee",ContactName(Str(r,"to"))==""?"Recipient":"Recipient, "+ContactName(Str(r,"to")),Str(r,"to"));
    details.Children.Add(new Border{Height=14});
    PaymentFact(details,"hash","Transaction ID",hash);
    var copy=ButtonFor("copyHash","Copy ID",()=>Copy(hash));
    copy.ToolTip="Copy transaction ID";
    details.Children.Add(PaymentActions(ButtonFor("back","Back to wallet",Account),copy));
    if(verified){
        var redacted=new Obj();
        redacted["sponsored"]=Covered(r);
        foreach(var key in new[]{"to","hash","block","activated","fee"})redacted[key]=r[key];
        var timer=PrivacyTimer();
        var number=Heavy(Amount(r["actual"]),44);number.TextWrapping=TextWrapping.NoWrap;NameControl(number,"value");privateFields.Add(number);
        inside.Children.Add(new Viewbox{Child=Hushed(number),Height=60,Stretch=Stretch.Uniform,StretchDirection=StretchDirection.DownOnly,HorizontalAlignment=HorizontalAlignment.Left});
        inside.Children.Add(Label("cUSDCMock moved",15,Ink));
        var left=Label("Left in your wallet: "+Amount(r["balance"]),15,Ink,false);NameControl(left,"remaining");left.Margin=new Thickness(0,8,0,0);inside.Children.Add(left);
        privateFields.Add(left);
        var hide=ButtonFor("hide","Hide amounts",Conceal);
        hide.ToolTip="Hide now (Esc)";hide.Margin=new Thickness(0);
        timer.Margin=new Thickness(12,0,0,0);
        var veil=new WrapPanel{Margin=new Thickness(0,16,0,0)};veil.Children.Add(hide);veil.Children.Add(timer);overview.Children.Add(veil);
        Add(Columns(overview,details,1.04));
        ShowTemporarily(timer,()=>Receipt(redacted,false));
        if(zero)Notice("Zero tokens moved. A gas fee was charged.",true);
    }else{
        inside.Children.Add(new Viewbox{Child=Hushed(Heavy(Muted,44,OnGold)),Height=60,Stretch=Stretch.Uniform,StretchDirection=StretchDirection.DownOnly,HorizontalAlignment=HorizontalAlignment.Left});
        var lead=Text("Decrypt to check how much moved.",15,Ink);lead.Margin=new Thickness(0,12,0,0);inside.Children.Add(lead);
        var actions=new WrapPanel{Margin=new Thickness(0,18,0,0)};
        actions.Children.Add(ButtonFor("verify","Decrypt and verify",async()=>await Pay("verify",new Obj{{"hash",hash}},answer=>Receipt(answer,true)),true));
        var prepare=ButtonFor("prepareRead","Prepare read access",async()=>await Pay("prepareRead",
            new Obj{{"hash",hash}},answer=>Notice("Private session ready. Select Decrypt and verify to request the amounts.")));
        prepare.ToolTip="Optional. Prepare cUSDCMock access without revealing amounts.";
        actions.Children.Add(prepare);
        foreach(Button b in actions.Children)b.Margin=new Thickness(0,0,10,8);
        overview.Children.Add(actions);
        Add(Columns(overview,details,1.04));
    }
 }
 [STAThread] public static void Main(){
    var app=new Application();
    app.Run(new Wallet());
 }
}
