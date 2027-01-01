using System;
using System.Globalization;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Automation;
using System.Windows.Media;
using Obj=System.Collections.Generic.Dictionary<string,object>;
sealed partial class Wallet {
    string ActionName(string k){
        switch(k){
          case "bnb":return "Send tBNB";
          case "usd":return "Send USDCMock";
          case "fund":return "Get test money";
          case "shield":return "Make private";
          case "unshield":return "Make public";
          case "finalize":return "Collect";
          case "payout":return "Received";
          case "prove":return "Proof link";
          default:return "Transfer";
        }
    }
    static bool OwnerOnly(Obj r){return r.ContainsKey("ownerOnly")&&r["ownerOnly"] is bool&&(bool)r["ownerOnly"];}
    string PrivacyText(string k,bool ownerOnly=false){
        if(ownerOnly){
            if(k=="shield")return "Separate test token. Amount and address are public. Only you can make it public again. Keep enough tBNB for both steps.";
            if(k=="unshield")return "Everyone sees the amount, and it cannot be undone. For 3 minutes the wallet can collect this exact payout by itself.";
            return "Sign to receive USDCMock in this wallet. Your payout is public. No one else can finish this request.";
        }
        switch(k){
          case "fund":return "Creates 100 test dollars and makes them private in one step. They have no value. Everyone can see your address and this amount, but not what you pay with it later.";
          case "shield":return "The amount and your address will be public. Only this amount is approved. Future confidential transfers hide their amounts.";
          case "unshield":return "Everyone sees the amount and your address, and it cannot be undone. For 3 minutes the wallet can collect this payout by itself. Someone else may finish it first, which can still cost a fee.";
          case "finalize":return "The exact payout and address will be public. Only the wallet that requested this conversion receives the funds.";
          case "bnb":case "usd":return "Public transfer. Anyone can see both addresses, the amount and network fee. Use cUSDCMock to hide the transfer amount.";
          default:return "Addresses and fees are public. The amount is encrypted. A recent conversion may reveal clues about the payment.";
        }
    }
    static string NativeAmount(object wei){
        string s=Convert.ToString(wei,CultureInfo.InvariantCulture).PadLeft(19,'0');
        return (s.Substring(0,s.Length-18)+"."+s.Substring(s.Length-18)).TrimEnd('0').TrimEnd('.')+" tBNB";
    }
    static bool Automatic(Obj r){return Str(r,"kind")=="unshield"&&Str(r,"automatic")=="True";}
    Button stopSettlement;
    void ClearStop(){
        if(stopSettlement!=null)foot.Children.Remove(stopSettlement);
        stopSettlement=null;
    }
    void Progress106(int step){Progress107(step,true);}
    void Progress107(int step,bool legacy){
        ClearStop();StartPage("","");
        var pane=PaymentPane("Make public");
        pane.Children.Add(Badge(legacy?"Older test token qUSDCMock":"cUSDCMock to USDCMock"));
        string[] names={"Submit request",legacy?"Verify Zama proof":"Verify request and proof","Sign and collect USDCMock"};
        for(int i=0;i<names.Length;i++){
            var line=Label((i<step?"✓    ":(i+1)+"    ")+names[i],17,i==step?OnGold:Ink);
            var tile=Tile(line,i==step?Gold:Paper,16);tile.Margin=new Thickness(0,0,0,8);
            NameControl(tile,"phase"+i);
            pane.Children.Add(tile);
            if(i==step)FloatIn(tile);
        }
        var side=new StackPanel{Margin=new Thickness(0,64,0,0)};
        side.Children.Add(Heavy(step==2?"Collecting funds":"Working privately",24));
        side.Children.Add(Text(step==2?"The final signature has been requested. Check History & pending if interrupted.":"One approval covers both steps for up to three minutes. Only this wallet receives the funds.",16,Ink));
        side.Children.Add(Text(legacy?"Maximum total fee   0.0004 tBNB":"Maximum total fee   0.00045 tBNB",15,Ink,true));
        if(step<2){
            side.Children.Add(Text("Stop locks the wallet. It cannot reverse a submitted request. Finish later from History & pending.",14,Ink));
            stopSettlement=ButtonFor("stopAuto","Stop automatic payout & lock",()=>{
                Lock();Notice("Automatic payout stopped. Reopen History & pending to check the request.",true);
            });
            foot.Children.Insert(0,stopSettlement);
        }
        Add(Columns(pane,side,1.1));
    }
    async System.Threading.Tasks.Task Complete106(Obj draft,string password){
        int origin=epoch;
        Obj burn=null,ready=null,paid=null;
        string issue=null;
        Action<string> reject=reason=>issue=reason;
        bool legacy=OwnerOnly(draft);
        Progress107(0,legacy);
        var sending=Pay("assetSend",new Obj{{"confirmed",true},{"review",draft}},r=>burn=r,true,password,reject);
        password=null;
        await sending;
        if(origin!=epoch)return;
        if(burn!=null && Str(burn,"requestId")!="" && OwnerOnly(burn)==legacy){
            Progress107(1,legacy);
            await Pay("autoProof",new Obj(),r=>ready=r,false,null,reject);
            if(origin!=epoch)return;
            if(ready!=null && Str(ready,"ready")=="True"){
                Progress107(2,legacy);
                await Pay("autoFinish",new Obj(),r=>paid=r,false,null,reject);
                if(origin!=epoch)return;
            }
        }
        ClearStop();
        if(paid!=null && Str(paid,"kind")=="finalize" && OwnerOnly(paid)==legacy){
            paid["totalFee"]=Convert.ToDecimal(burn["fee"],CultureInfo.InvariantCulture)+Convert.ToDecimal(paid["fee"],CultureInfo.InvariantCulture);
            AssetReceipt(paid);
            if(!IsActive && coverTransfer!=null)coverTransfer();
        }else{
            string error=issue!=null?ErrorText(issue):status.Text;
            ShowAssets(legacy);
            if(!legacy && burn!=null && Str(burn,"hash")!=""){
                // Never infer a successful payout from a closed request or an RPC error.
                await ReadPayout(Str(burn,"hash"),issue??"unverified",ready!=null&&paid==null);
                return;
            }
            if(error=="Incorrect password. Nothing was sent.")Notice(error,true);
            else Notice("Automatic payout paused. Check History & pending before trying again. "+error,true);
        }
    }
    static string PairKey(Obj r,string id){
        return Str(r,id)==""?"":(OwnerOnly(r)?"q:":"c:")+Str(r,id);
    }
    void UnshieldDetails(Obj request,Obj finish){
        StartPage("","");
        var left=PaymentPane("Make public");
        left.Children.Add(Badge(OwnerOnly(request)?"Older test token qUSDCMock":"cUSDCMock"));
        var right=new StackPanel();
        var both=new[]{request,finish};
        for(int i=0;i<2;i++){
            var row=both[i];var pane=i==0?left:right;
            bool pending=Convert.ToBoolean(row["pending"]);
            bool attempt=Str(row,"failed")=="True"||pending;
            pane.Children.Add(Heavy(i==0?"1.  Request":attempt?"2.  Your attempt":"2.  Payout",20));
            if(!pending){
                FactLine(pane,"pairFee"+i,"Fee paid",Fee(row["fee"]));
                FactLine(pane,"pairBlock"+i,"Block",Str(row,"block"));
            }
            pane.Children.Add(ButtonFor("pairOpen"+i,pending?"Check receipt":"View receipt",async()=>{
                if(Str(row,"external")=="True")await CheckPayout(Str(request,"hash"));
                else if(pending)await RecoverAsset(Str(row,"nonce"));
                else await Pay("assetCheck",new Obj{{"nonce",Str(row,"nonce")}},AssetReceipt);
            }));
        }
        if(Str(finish,"external")=="True")right.Children.Add(Text("Your wallet paid no payout fee.",14,Ink));
        if(Str(finish,"failed")=="True"||Convert.ToBoolean(finish["pending"])){
            bool verified=Str(request,"paid")=="True";
            right.Children.Add(Text(verified?"Funds received. The wallet attempt has a separate fee status.":"Payment not verified yet. Do not repeat the request.",14,Ink));
            if(verified && request["payout"] is Obj)
                FactLine(right,"actualBlock","Payout block",Str((Obj)request["payout"],"block"));
            right.Children.Add(ButtonFor("recheckRace",verified?"View payment":"Check payment",async()=>await ReadPayout(Str(request,"hash"),"closedRequest",false)));
        }
        if(!Convert.ToBoolean(finish["pending"]))FactLine(right,"pairTotal","Total fees",Fee(Convert.ToDecimal(request["fee"])+Convert.ToDecimal(finish["fee"])));
        right.Children.Add(ButtonFor("back","History & pending",Conversions,true));
        TransferPage(Columns(left,right,1.05));
    }
    void Assets(){ShowAssets(false);}
    void ShowAssets(bool ownerOnly){
        string symbol=ownerOnly?"qUSDCMock":"cUSDCMock";
        Go("convertTab");StartPage("","");
        Add(PaymentPane("Convert"));
        StackPanel left,right;
        var open=Slip("publicSide","Public, everyone sees these",true,out left);
        var closed=Slip("privateSide",ownerOnly?"Private, older test token":"Private, only you see this",false,out right);
        var rows=new StackPanel{MinHeight=96};
        Action<string,string,string> fill=(native,usd,credit)=>{rows.Children.Clear();
            SlipLine(rows,"USDCMock",usd,"usdValue");SlipLine(rows,"tBNB",native,"nativeValue");SlipLine(rows,"Fee credit",credit,"depositValue");};
        fill("Hidden","Hidden","Hidden");left.Children.Add(rows);
        var timer=PrivacyTimer();timer.Margin=new Thickness(0,10,0,0);
        var show=ButtonFor("loadAssets","Show",async()=>{
            Conceal();int before=privacyEpoch;
            await Pay("assets",new Obj(),r=>{
                if(!MayReveal(before))return;
                fill(NativeAmount(r["native"]).Replace(" tBNB",""),Amount(r["balance"]),NativeAmount(r["deposit"]));
                ShowTemporarily(timer,()=>fill("Hidden","Hidden","Hidden"));
            });
        });
        AutomationProperties.SetName(show,"Show public balances");
        Action<Panel,Button[]> tools=(panel,buttons)=>{
            var line=Small(buttons);line.Margin=new Thickness(0,8,0,-8);
            panel.Children.Add(line);
        };
        tools(left,new[]{show,ButtonFor("usd","Send USDCMock",()=>AssetForm("usd")),ButtonFor("bnb","Send tBNB",()=>AssetForm("bnb"))});
        var secret=Heavy(Muted,46);NameControl(secret,"confidentialValue");secret.TextWrapping=TextWrapping.NoWrap;privateFields.Add(secret);
        var value=new StackPanel{MinHeight=96};
        value.Children.Add(new Viewbox{Child=Hushed(secret),Height=62,Stretch=Stretch.Uniform,StretchDirection=StretchDirection.DownOnly,HorizontalAlignment=HorizontalAlignment.Left});
        value.Children.Add(Label(symbol,15,Ink));right.Children.Add(value);
        var decrypt=ButtonFor("decryptAsset","Show",async()=>{
            Conceal();int before=privacyEpoch;
            await Pay("balance",new Obj{{"ownerOnly",ownerOnly}},r=>{
                if(!MayReveal(before))return;
                secret.Text=Amount(r["balance"]);
                ShowTemporarily(timer,()=>{secret.Text=Muted;});
            });
        });
        AutomationProperties.SetName(decrypt,"Show private balance");
        tools(right,ownerOnly?new[]{decrypt}:new[]{decrypt,ButtonFor("privateSend","Send",Compose)});
        Add(Side(open,closed));Add(timer);
        var turn=Side(ButtonFor("shield","Make private",()=>AssetForm("shield",ownerOnly),true),ButtonFor("unshield","Make public",()=>AssetForm("unshield",ownerOnly)));
        foreach(FrameworkElement b in turn.Children){b.Margin=new Thickness(0,8,0,0);b.MinHeight=54;}
        Add(turn);
        var rule=Text(ownerOnly?"Separate test token. Only you can make it public again. Both steps cost a fee and show the amount.":"USDCMock and cUSDCMock convert one for one. Everyone can see the amount you convert, but not what you pay with it later.",15,Ink);
        rule.Margin=new Thickness(0,18,0,14);Add(rule);
        var history=ButtonFor("conversions","History & pending",Conversions);var conceal=ButtonFor("hideAssets","Hide amounts",Conceal);
        var rest=ownerOnly?Small(history,conceal):Small(ButtonFor("fund","Get test money",Fund),history,conceal);
        if(ownerOnly)rest.Children.Add(Small(ButtonFor("ownerAssets","Return to cUSDCMock",Assets)));
        Add(rest);
    }
    // USDCMock is a free test token. The amount is fixed here, in the engine and in the core.
    async void Fund(){
        await Pay("assetReview",new Obj{{"ownerOnly",false},{"automatic",false},{"kind","fund"},{"to",account},{"amount","100"}},Review);
    }
    void AssetForm(string k,bool ownerOnly=false){
        string symbol=ownerOnly?"qUSDCMock":"cUSDCMock";
        StartPage("","");
        bool direct=k=="bnb"||k=="usd";
        var form=PaymentPane(ActionName(k));
        var address=direct?Field("assetTo","Recipient address","",form):null;
        if(!direct)PaymentFact(form,"address","Your wallet",account);
        string ticker=k=="bnb"?"tBNB":k=="unshield"?symbol:"USDCMock";
        var amount=Field("assetAmount","Amount in "+ticker,"",form);
        amount.IsUndoEnabled=false;amount.FontFamily=Display;amount.FontWeight=FontWeights.Bold;amount.FontSize=38;amount.MinHeight=68;
        if(!ownerOnly && k=="unshield"){
            var note=Text("The wallet checks the payout and signs once if it is still open.",14,Ink);
            NameControl(note,"pqAutomatic");
            form.Children.Add(note);
        }
        form.Children.Add(PaymentActions(ButtonFor("assetReview","Review",async()=>{
            var raw=amount.Text.Trim();
            decimal n;
            if(!Decimal.TryParse(raw,NumberStyles.AllowDecimalPoint,CultureInfo.InvariantCulture,out n)||n<=0 ||
               (k!="bnb" && !ValidAmount(raw,out n))){Notice("Check the amount and decimal places.",true);return;}
            await Pay("assetReview",new Obj{{"ownerOnly",ownerOnly},{"automatic",k=="unshield"},{"kind",k},{"to",direct?address.Text.Trim():account},{"amount",raw}},Review);
        },true),ButtonFor("back","Cancel",()=>ShowAssets(ownerOnly))));
        StackPanel side;
        var slip=Slip("othersSee","What everyone will see",true,out side);slip.Margin=new Thickness(0,64,0,0);
        side.Children.Add(Text(PrivacyText(k,ownerOnly),15,Ink));
        if(!direct)side.Children.Add(Text(k=="shield"?"USDCMock becomes "+symbol+", one for one":symbol+" becomes USDCMock, one for one",15,Ink,true));
        side.Children.Add(Text(k=="unshield"?(ownerOnly?"One approval for two steps. Maximum total fee 0.0004 tBNB.":"One confirmation. Reserve up to 0.00045 tBNB for both steps."):"Fee limit 0.000225 tBNB. First use activates the wallet.",14,Ink));
        TransferPage(Columns(form,slip,1.2));
    }
    void AssetRow(Panel list,string nonce,string label,Action open,bool attention){
        var end=attention?(UIElement)Badge("Check"):Symbol("\uE76C",13,Ink);
        list.Children.Add(Ruled(RowButton("assetRow"+nonce,label,Entry("\uE8AB",label,"",end),open)));
    }
    async void Conversions(){
        await Pay("assetLog",new Obj(),ShowConversions);
    }
    void ShowConversions(Obj r){
            StartPage("","");
            var list=PaymentPane("Conversions");
            var rows=(System.Collections.IList)r["rows"];
            if(rows.Count==0)list.Children.Add(Text("No public transfers or conversions saved on this PC.",15,Ink));
            var requests=new System.Collections.Generic.Dictionary<string,Obj>();
            var finishes=new System.Collections.Generic.Dictionary<string,Obj>();
            bool attention=false,stuck=false;
            foreach(Obj e in rows){
                if(PairKey(e,"requestId")!="")requests[PairKey(e,"requestId")]=e;
                if(PairKey(e,"finishId")!="")finishes[PairKey(e,"finishId")]=e;
                if(Convert.ToBoolean(e["pending"])||(Convert.ToBoolean(e["resume"])&&!Convert.ToBoolean(e["paid"])))attention=true;
            }
            foreach(Obj e in rows)if(Convert.ToBoolean(e["pending"]))stuck=true;
            if(identity!=null)identity["assetAttention"]=attention;
            foreach(Obj e in rows){
                // Finished proofs have their own page. A pending one still blocks the next step.
                if(Str(e,"kind")=="prove" && !Convert.ToBoolean(e["pending"]))continue;
                if(finishes.ContainsKey(PairKey(e,"requestId")))continue;
                if(Str(e,"paid")=="True" && e.ContainsKey("payout") && e["payout"] is Obj){
                    Obj payment=(Obj)e["payout"];
                    payment["external"]=true;payment["fee"]="0";payment["pending"]=false;
                    Obj original=e;
                    AssetRow(list,Str(e,"nonce"),"Made public, received",()=>UnshieldDetails(original,payment),false);
                    continue;
                }
                Obj request;
                if(requests.TryGetValue(PairKey(e,"finishId"),out request)){
                    Obj finish=e;
                    bool checking=Convert.ToBoolean(finish["pending"]);
                    string result=Str(finish,"outcome");
                    string tag=(OwnerOnly(e)?"qUSDCMock":"cUSDCMock")+", made public: "+
                        (result=="paid-pending"?"Paid · fee pending":result=="paid-failed"?"Paid · attempt failed":
                         result=="check-payout"?"Check payment":checking?"Check payout":"2 receipts");
                    AssetRow(list,Str(request,"nonce"),tag,()=>UnshieldDetails(request,finish),checking);
                    continue;
                }
                var row=e;string id=Str(row,"nonce");
                bool pending=Convert.ToBoolean(row["pending"]),resume=Convert.ToBoolean(row["resume"]);
                string label=(OwnerOnly(row)?"qUSDCMock, ":"")+ActionName(Str(row,"kind"))+": "+(pending?"Check receipt":resume?(Convert.ToBoolean(row["paid"])?"Paid • receipt":"Check payout"):(Str(row,"failed")=="True"?"Failed, fee paid • Block ":"Block ")+Str(row,"block"));
                AssetRow(list,id,label,async()=>{
                    if(pending)await RecoverAsset(id);
                    else if(resume)await CheckPayout(Str(row,"hash"));
                    else await Pay("assetCheck",new Obj{{"nonce",id}},AssetReceipt);
                },pending||resume);
            }
            var right=new StackPanel{Margin=new Thickness(0,64,0,0)};
            if(stuck)right.Children.Add(ButtonFor("release","Cancel a pending payment",ReleasePage));
            var find=Heavy("Find an earlier request",22);find.Margin=new Thickness(0,0,0,8);right.Children.Add(find);
            right.Children.Add(Text("After restoring a wallet, enter the transaction ID of your earlier conversion. We verify any existing payout before asking you to finish.",14,Ink));
            var tx=Field("assetHash","Request transaction hash","",right);
            right.Children.Add(PaymentActions(ButtonFor("assetFind","Find request",async()=>{
                await CheckPayout(tx.Text.Trim());
            }),ButtonFor("back","Back",Assets)));
            var older=Small(ButtonFor("ownerAssets","Older test token qUSDCMock",()=>{Conceal();ShowAssets(true);}));older.Margin=new Thickness(0,24,0,0);right.Children.Add(older);
            Add(Columns(list,right,1.12));
    }
    async System.Threading.Tasks.Task RecoverAsset(string nonce){
        Obj recovered=null;
        int before=privacyEpoch;
        await Pay("assetCheck",new Obj{{"nonce",nonce}},r=>recovered=r);
        if(recovered==null||!MayReveal(before))return;
        AssetReceipt(recovered);
        if(Str(recovered,"kind")=="unshield")await PreparePayout(Str(recovered,"hash"),Str(recovered,"requestId"),OwnerOnly(recovered));
    }
    async System.Threading.Tasks.Task SubmitAsset(Obj draft,string password,string sourceHash){
        if(Automatic(draft)){
            var run=Complete106(draft,password);password=null;await run;return;
        }
        string kind=Str(draft,"kind"),problem=null;
        int before=privacyEpoch;
        Obj accepted=null;
        Action<string> rejected=null;
        if(kind=="finalize")rejected=reason=>problem=reason;
        await Pay("assetSend",new Obj{{"confirmed",true},{"review",draft}},r=>accepted=r,true,password,rejected);
        password=null;
        if(accepted!=null){
            bool follow=MayReveal(before)&&kind=="unshield"&&Str(accepted,"kind")==kind;
            if(Str(accepted,"failed")=="True" && !String.IsNullOrEmpty(sourceHash)){
                await ReadPayout(sourceHash,"closedRequest",false);return;
            }
            AssetReceipt(accepted);
            if(follow)await PreparePayout(Str(accepted,"hash"),Str(accepted,"requestId"),OwnerOnly(accepted));
        }else if(problem!=null){
            bool visible=MayReveal(before);
            Assets();
            if(visible&&kind=="finalize"&&!String.IsNullOrEmpty(sourceHash)){
                await ReadPayout(sourceHash,problem,problem!="closedRequest");
            }else Notice("Check History & pending before trying again. "+ErrorText(problem),true);
        }
    }
    // A failed finalization can race an external settlement. Only re-read here.
    // A new approval is never inferred from the original request.
    async System.Threading.Tasks.Task<Obj> ReadPayout(string hash,string problem,bool uncertain){
        int before=privacyEpoch;
        Obj handle=null;
        string warning=uncertain?" Check any pending fee or transaction in History & pending.":"";
        await Pay("findUnwrap",new Obj{{"hash",hash}},a=>{
            if(!MayReveal(before))return;
            if(Str(a,"kind")=="payout"){
                AssetReceipt(a);
                if(uncertain)Notice("Payout received."+warning,true);
            }else if(problem!=null){
                Notice("The conversion is still open. Use Check payout in History & pending. Do not start another one."+warning,true);
            }else handle=a;
        },false,null,reason=>Notice("Payout not verified yet. Check History & pending later. Do not start another conversion."+warning,true));
        return MayReveal(before)?handle:null;
    }
    async System.Threading.Tasks.Task PreparePayout(string hash,string handle,bool ownerOnly){
        int before=privacyEpoch;
        string problem=null;
        await Pay("assetReview",new Obj{{"kind","finalize"},{"handle",handle},{"ownerOnly",ownerOnly}},r=>{
            if(MayReveal(before))ReviewDetails(r,hash);
        },false,null,reason=>problem=reason);
        if(problem!=null&&MayReveal(before))await ReadPayout(hash,problem,false);
    }
    async System.Threading.Tasks.Task CheckPayout(string hash){
        Obj handle=await ReadPayout(hash,null,false);
        if(handle!=null)await PreparePayout(hash,Str(handle,"handle"),OwnerOnly(handle));
    }
    void AssetReceipt(Obj r){
        ForgetBalance();StartPage("","");
        string kind=Str(r,"kind");
        if(kind=="prove"){Proofs();return;}
        if(kind=="failed"){
            var failed=PaymentPane("Payout attempt failed");
            FactLine(failed,"attemptFee","Network fee",Fee(r["fee"]));
            failed.Children.Add(Text("This attempt did not pay out. Check the original request before trying again.",15,Ink));
            failed.Children.Add(ButtonFor("assetHistory","History & pending",Conversions,true));
            Add(failed);return;
        }
        var panel=PaymentPane(kind=="unshield"?"Request recorded":"Confirmed");
        var side=new StackPanel{Margin=new Thickness(0,64,0,0)};
        string ticker=kind=="unshield"?(OwnerOnly(r)?" qUSDCMock":" cUSDCMock"):kind=="fund"?" cUSDCMock":" USDCMock";
        var facts=new StackPanel();
        PaymentFact(facts,"assetPayee","To",Str(r,"to"));
        if(kind=="payout"){
            FactLine(facts,"assetPaid","USDCMock received",Amount(r["units"]));
            side.Children.Add(Text("Payment verified. No further signature needed.",15,Ink,true));
            if(Str(r,"pendingFee")=="True")side.Children.Add(Text("A network fee may still be pending. Check History & pending.",14,Ink));
            else if(Str(r,"failed")=="True")side.Children.Add(Text("Funds received. Total includes the fee for your failed attempt.",14,Ink));
            else if(Str(r,"external")=="True")side.Children.Add(Text("Payout fee paid by another caller. No second fee for you.",14,Ink));
        }else FactLine(facts,"assetPaid","Fee paid",Fee(r["fee"]));
        if(r.ContainsKey("totalFee"))FactLine(facts,"totalFee","Total paid",Fee(r["totalFee"]));
        FactLine(facts,"assetBlock","Block",Str(r,"block"));
        panel.Children.Add(SummaryCard(AmountPanel(ActionName(kind),kind=="bnb"?NativeAmount(r["units"]):Amount(r["units"])+ticker),facts,true));
        if(kind=="finalize"&&!OwnerOnly(r))side.Children.Add(Badge("Payout confirmed"));
        if(OwnerOnly(r))side.Children.Add(Badge("Older test token qUSDCMock"));
        PaymentFact(side,"assetTx","Transaction",Str(r,"hash"));
        if(kind=="unshield")side.Children.Add(Text(OwnerOnly(r)?"Only this wallet can finish. Review the second fee now or resume from History & pending.":"Your request is saved. If a second fee is needed, you can review it before signing. Resume later in History & pending.",15,Ink));
        if(kind=="unshield")side.Children.Add(ButtonFor("checkPayout","Check payout",async()=>await CheckPayout(Str(r,"hash"))));
        side.Children.Add(PaymentActions(ButtonFor("assetHistory","History & pending",Conversions,true),ButtonFor("back","Wallet",Account)));
        TransferPage(Columns(panel,side,1.14));
    }
}
