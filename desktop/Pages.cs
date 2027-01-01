using System;
using System.Windows;
using System.Windows.Media;
using System.Windows.Controls;
using System.Windows.Automation;
using System.Windows.Threading;
using System.Threading.Tasks;
using Obj=System.Collections.Generic.Dictionary<string,object>;

sealed partial class Wallet {
 static string Short(string address) {
    return address.Length<=21?address:address.Substring(0,10)+"…"+address.Substring(address.Length-8);
 }
 static string StepLabel(string action) {
    switch(action) {
        case "assets":return "Loading public balances";
        case "autoProof":return "Checking public proof";
        case "autoFinish":return "Collecting USDCMock";
        case "assetLog":return "Opening asset history";
        case "assetReview":return "Checking amount and fees";
        case "assetSend":return "Waiting for confirmation";
        case "proveReview":return "Checking payments";
        case "findUnwrap":return "Verifying payout";
        case "connect": return "Connecting privately";
        case "review": return "Checking payment details";
        case "submit": return "Sending payment";
        case "balance": return "Revealing balance";
        case "creditReview":return "Checking fee credit";
        case "withdraw":return "Withdrawing credit";
        case "checkCredit":return "Checking withdrawal";
        case "fees": return "Checking BNB balance";
        case "activate": return "Activating wallet";
        case "release": return "Cancelling payment";
        case "detail": return "Checking payment";
        case "recover": return "Checking latest transfer";
        case "prepareRead": return "Preparing private access";
        case "verify": return "Verifying amounts";
        default: return "Checking wallet";
    }
 }
 void Home() {
    Go("");StartPage("","");
    frame.Background=ColorOf(Hush);stamp.Foreground=ColorOf(Ink);
    var story=new StackPanel{Margin=new Thickness(0,40,0,0)};
    var line=Line();NameControl(line,"title");
    line.Children.Add(Heavy("I paid Mai",118));
    var amount=Blot(132);amount.Margin=new Thickness(36,12,0,0);line.Children.Add(amount);
    story.Children.Add(new Viewbox{Child=line,Stretch=Stretch.Uniform,StretchDirection=StretchDirection.DownOnly,HorizontalAlignment=HorizontalAlignment.Left});
    var text=Text("On BNB Chain everyone can see that you paid. With Blot, only the two of you can see how much.",22,Ink);
    text.MaxWidth=700;text.HorizontalAlignment=HorizontalAlignment.Left;text.LineHeight=32;text.Margin=new Thickness(6,26,0,34);story.Children.Add(text);
    var actions=new WrapPanel();
    foreach(var b in new[]{ButtonFor("open","Open wallet",()=>Access("open"),true),ButtonFor("new","Create wallet",()=>Access("new"))}){
        b.MinHeight=54;b.Padding=new Thickness(26,12,26,13);b.Margin=new Thickness(0,0,12,12);actions.Children.Add(b);
    }
    story.Children.Add(actions);
    var recover=Small(ButtonFor("restore","Open backup",()=>Access("restore")),ButtonFor("words","Recover with 24 words",()=>Access("words")));recover.Margin=new Thickness(0,8,0,0);
    story.Children.Add(recover);
    Add(story);
 }
 void Guide(){
    if(busy || account!="")return;
    Go("");StartPage("","");
    var left=PaymentPane("Your first payment");
    var right=PaymentPane("Need help?");
    Action<StackPanel,string,string> step=(panel,title,text)=>{
        var heading=Text(title,18,Ink,true);
        heading.Margin=new Thickness(0,14,0,4);
        panel.Children.Add(heading);
        panel.Children.Add(Text(text,16,Ink));
    };
    step(left,"1   Create your wallet","Choose a password you use nowhere else. Then open Settings, write down the 24 words and keep them offline.");
    step(left,"2   Add test tokens","Send at least 0.0005 tBNB to the address under Receive. Then open Convert and choose Get test money.");
    step(left,"3   Pay and check","Check the full address before you confirm. After sending, choose Decrypt and verify to see what moved.");
    step(right,"No receipt yet?","Do not send again. Open Activity and check the latest transfer first.");
    step(right,"Balance unavailable?","A new wallet becomes active with its first payment. You can also activate it from Show balance.");
    step(right,"Lost access?","Open a backup with its password, or use your 24 words. Compare the address before saving.");
    var back=Small(ButtonFor("back","Back to start",Home,true));
    back.Margin=new Thickness(0,18,0,0);left.Children.Add(back);
    Add(Columns(left,right,1.02));
 }
 void Back(){if(account=="")Home();else Account();}
 void UncertainPayment(){
    Go("activity");StartPage("Check before you pay again","Your payment may already be on its way. Wait for a matching receipt.");
    Section("1   Check the latest transfer");
    Note("Match the recipient and transaction ID. An older receipt is not confirmation.");
    Section("2   Verify what moved");
    Note("Choose Decrypt and verify. Fees may apply even if zero tokens moved. If the result is unclear, wait and check again.");
    Add(PaymentActions(ButtonFor("recover","Check latest transfer",Recover,true),ButtonFor("back","View activity",Activity)));
    Section("3   Still no receipt?");
    Add(Small(ButtonFor("release","Cancel this payment",ReleasePage)));
 }
 // The payment and its cancellation share one nonce. Only one can execute.
 void ReleasePage(){
    if(busy || account=="")return;
    Go("activity");StartPage("Cancel a pending payment","Use this when a payment has no receipt. If it already went through, nothing is cancelled.");
    Note("No tokens move. The network fee is up to 0.0000912 tBNB and is public.");
    var password=Password("releasePassword","Wallet password");
    var consent=Tick("releaseConsent","I approve this cancellation and fee.");
    paymentApproval=consent;Add(consent);
    var confirm=ButtonFor("releaseConfirm","Cancel payment",async()=>{
        if(busy || !IsActive || consent!=paymentApproval || !consent.IsVisible)return;
        if(consent.IsChecked!=true){Notice("Approve the cancellation first.",true);return;}
        if(!HasPassword(password)){Notice("Enter your wallet password.",true);password.Focus();return;}
        string pw=password.Password;password.Clear();consent.IsChecked=false;
        await Pay("release",new Obj{{"confirmed",true}},r=>{
            Account();
            NotifyAfterActivity(Str(r,"cancelled")=="True"?"Payment cancelled. No tokens moved. Fee "+Fee(r["fee"])+".":
                "The original payment already went through. Check its receipt.");
        },false,pw);
    },true);
    Add(PaymentActions(confirm,ButtonFor("back","Back",Activity)));
 }
 void Account(){
    Go("wallet");StartPage("","");
    var left=new StackPanel();
    var token=Label("Private balance, in cUSDCMock",16,Ink);NameControl(token,"title");left.Children.Add(token);
    var value=Heavy(Muted,88,OnGold);NameControl(value,"privateBalance");value.TextWrapping=TextWrapping.NoWrap;
    privateFields.Add(value);
    left.Children.Add(new Viewbox{Stretch=Stretch.Uniform,StretchDirection=StretchDirection.DownOnly,HorizontalAlignment=HorizontalAlignment.Left,Child=Hushed(value),Height=112,Margin=new Thickness(0,6,0,8)});
    var reveal=ButtonFor("balance","Show balance",async()=>{
        if(ShowUpdated())return;
        int at=changeId+1;
        await Pay("balance",new Obj(),result=>{
            if(at==changeId && revealBalance!=null)revealBalance(result);
            else Notice("Activity changed. Check your balance again.");
        });
    });
    reveal.ToolTip="Reveal for 30 seconds. Leaving this window hides the balance.";
    var hide=ButtonFor("hide","Hide balance",Conceal);hide.ToolTip="Hide now (Esc)";hide.Visibility=Visibility.Collapsed;
    var timer=PrivacyTimer();timer.Foreground=ColorOf(OnGold);
    var send=ButtonFor("send","Send",Compose,true);var receive=ButtonFor("receive","Receive",Receive);
    var actions=new WrapPanel{Margin=new Thickness(0,4,0,0)};
    foreach(var b in new[]{send,receive,reveal,hide}){b.MinHeight=48;b.Padding=new Thickness(22,10,22,11);b.Margin=new Thickness(0,0,10,0);actions.Children.Add(b);}
    actions.Children.Add(timer);left.Children.Add(actions);
    StackPanel card;
    var slip=Slip("addressTitle","Everyone can see your address",true,out card);
    var fullAddress=Mono(account,14);NameControl(fullAddress,"address");fullAddress.TextWrapping=TextWrapping.NoWrap;
    card.Children.Add(new Viewbox{Child=fullAddress,Stretch=Stretch.Uniform,StretchDirection=StretchDirection.DownOnly,HorizontalAlignment=HorizontalAlignment.Left});
    var links=Small(ButtonFor("copy","Copy",()=>Copy(account)),ButtonFor("assets","Convert",Assets));links.Margin=new Thickness(0,16,0,-8);
    card.Children.Add(links);
    var aside=new StackPanel{Margin=new Thickness(0,28,0,0)};aside.Children.Add(slip);
    if(identity!=null && Str(identity,"assetAttention")=="True"){
        var pending=ButtonFor("pendingAssets","Check pending conversions",Conversions,true);pending.Margin=new Thickness(0,12,0,0);aside.Children.Add(pending);
    }
    Stage(Columns(left,aside,1.5));
    var recent=new StackPanel();NameControl(recent,"recent");
    var tools=Small(ButtonFor("recover","Check latest transfer",Recover),ButtonFor("privacy","Privacy check",PrivacyCenter));
    Add(Between(Heavy("Recent payments",24),tools));
    syncLine=Text(syncMessage,14,Ink,true);NameControl(syncLine,"walletUpdates");syncLine.Margin=new Thickness(0,2,0,4);Add(syncLine);
    Add(recent);
    revealBalance=delegate(Obj r){
        if(!MayReveal(privacyEpoch))return;
        value.Text=Amount(r["balance"]);reveal.Visibility=Visibility.Collapsed;hide.Visibility=Visibility.Visible;
        ShowTemporarily(timer,delegate{
            value.Text=Muted;hide.Visibility=Visibility.Collapsed;reveal.Visibility=Visibility.Visible;
        });
    };
    LoadActivity(recent,3);
 }
 Action<Obj> revealBalance;
 string accountNotice;
 void NotifyAfterActivity(string message){accountNotice=message;Notice(message);}
 void Activity() {
    Go("activity");StartPage("","");
    var chain=PaymentPane("Activity");
    var tools=Small(ButtonFor("recover","Check latest transfer",Recover),ButtonFor("contacts","Contacts",()=>Contacts("","",Activity)),ButtonFor("proofs","Proof links",Proofs));
    tools.VerticalAlignment=VerticalAlignment.Center;
    Add(Between(chain,tools));
    var all=new StackPanel();Add(all);WatchInbox(true,all);
    var own=Heavy("Sent from this PC",24);own.Margin=new Thickness(0,30,0,4);Add(own);
    var list=new StackPanel();Add(list);LoadActivity(list,20);
 }
 async void LoadActivity(StackPanel list,int max) {
    int origin=view;
    await Dispatcher.Yield(DispatcherPriority.Background);
    while(origin==view && passive!=null && !passive.IsCompleted)await Task.Delay(150);
    if(origin!=view||busy)return;
    await Call(new{cmd="activity"},"Reading local activity",answer=>{
        if(origin!=view)return;
        ShowActivity(list,max,(System.Collections.IList)answer);
        if(accountNotice!=null){Notice(accountNotice);accountNotice=null;}
    });
 }
 void ShowActivity(StackPanel list,int max,System.Collections.IList entries){
        if(entries.Count==0){
            var note=new StackPanel{Margin=new Thickness(0,16,0,0)};
            note.Children.Add(Label("No payments yet",18,Ink));
            var guide=Label("Your first payment will appear here, with its amount under ink.",15,Grey,false);guide.Margin=new Thickness(0,4,0,0);note.Children.Add(guide);
            if(max<20){
                guide.Text="Send a little tBNB to this wallet for fees, then get 100 test dollars to pay with.";
                var start=Small(ButtonFor("fund","Get test money",Fund));start.Margin=new Thickness(0,14,0,0);note.Children.Add(start);
            }
            list.Children.Add(note);return;
        }
        for(int i=0;i<Math.Min(entries.Count,max);i++){
            var entry=(Obj)entries[i];
            string address=Str(entry,"to"),block=Str(entry,"block"),hash=Str(entry,"hash");
            var info=new StackPanel{Margin=new Thickness(50,4,12,14),Visibility=Visibility.Collapsed};
            info.Children.Add(Text("Recipient",13,Grey));info.Children.Add(Mono(address,14));
            var tx=Text("Transaction ID",13,Grey);tx.Margin=new Thickness(0,10,0,6);info.Children.Add(tx);info.Children.Add(Mono(hash,14));
            var copyId=ButtonFor("copyHash"+i,"Copy ID",()=>Copy(hash));
            var again=ButtonFor("reuse"+i,"Pay again",()=>EditPayment(address,""));
            again.ToolTip="New transfer. Check the recipient and enter a new amount.";
            var more=block==""?Small(copyId):Small(again,copyId);more.Margin=new Thickness(0,12,0,0);
            info.Children.Add(more);
            string name=ContactName(address);if(name=="")name=Short(address);
            string state=block==""?"Not confirmed yet":(Str(entry,"failed")=="True"?"Failed, fee paid, block ":"Confirmed in block ")+block;
            var head=new StackPanel();
            head.Children.Add(RowButton("record"+i,"To "+name+". "+state,Entry("\uE74A","To "+name,state,Blot(22)),()=>info.Visibility=info.Visibility==Visibility.Visible?Visibility.Collapsed:Visibility.Visible));
            head.Children.Add(info);
            list.Children.Add(Ruled(head));
        }
 }
 async void Recover(){await Pay("recover",new Obj(),r=>Receipt(r,false));}
 void Security(){
    Go("security");StartPage("","");
    var recovery=PaymentPane("Settings");
    var list=new StackPanel{Margin=new Thickness(12,0,12,0)};recovery.Children.Add(list);
    Setting(list,"recovery","\uE8D7","Recovery words","24 words that open this wallet anywhere. Keep them offline.",ShowRecoveryWarning);
    Setting(list,"backup","\uE896","Encrypted backup","A second copy of your wallet file",()=>Access("backup"));
    Setting(list,"gas","\uE945","Network fees","Your tBNB and fee credit",Gas);
    Setting(list,"contacts","\uE77B","Contacts","Saved on this PC only",()=>Contacts("","",Security));
    Setting(list,"privacy","\uE72E","Privacy check","Test your key and the Nym route",PrivacyCenter);
    Setting(list,"check","\uE8FB","Check my key","A local signature test",async()=>await Call(new {cmd="verify_key"},"Checking your key",v=>Notice("Your key passed the local signature check.")));
    var privacy=new StackPanel{Margin=new Thickness(0,64,0,0)};
    var rule=Heavy("This session",22);rule.Margin=new Thickness(0,0,0,8);privacy.Children.Add(rule);
    privacy.Children.Add(Text("The wallet locks after 5 minutes, when Windows locks, or with Ctrl + L. Balances hide after 30 seconds.",14,Ink));
    var checks=Small(ButtonFor("prime","Connect Nym",async()=>await Pay("connect",new Obj(),r=>Notice("Connected through Nym. Lock to disconnect."))),
        ButtonFor("status","Activation",async()=>await Pay("status",new Obj(),r=>Notice(Convert.ToBoolean(r["active"])?"Your wallet is active.":"Your wallet activates when you first send."))));
    checks.Margin=new Thickness(0,8,0,8);privacy.Children.Add(checks);
    privacy.Children.Add(Option("autoConnect","Connect Nym on unlock",autoConnect,v=>SaveOptions(v,liveInbox)));
    var watchOption=Option("autoWatch","Watch payments while unlocked",liveInbox,v=>SaveOptions(autoConnect,v));
    privacy.Children.Add(watchOption);
    var refreshOption=Option("autoBalance","Refresh on receipt this session",autoBalance,v=>{
        if(v && !liveInbox){Notice("Turn on payment updates first.");return false;}
        autoBalance=v;if(!v)ForgetBalance();return true;
    });
    refreshOption.IsEnabled=liveInbox;
    watchOption.Click+=delegate{refreshOption.IsEnabled=liveInbox;refreshOption.IsChecked=autoBalance;};
    privacy.Children.Add(refreshOption);
    privacy.Children.Add(Text("First two settings stay on this PC. Refresh may ask Zama for read access when a payment arrives. Amounts stay hidden.",14,Grey));
    var about=Text("BSC Testnet 97, ML-DSA-65, Zama FHE\nNetwork requests use Nym. Locking ends the session. Existing permits remain valid.",13,Ink);
    about.Visibility=Visibility.Collapsed;
    var details=ButtonFor("details","Technical details",()=>about.Visibility=about.Visibility==Visibility.Visible?Visibility.Collapsed:Visibility.Visible);
    privacy.Children.Add(Small(details));
    privacy.Children.Add(about);
    Add(Columns(recovery,privacy,1.02));
 }
}
