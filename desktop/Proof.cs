using System;
using System.Collections;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Windows;
using System.Windows.Automation;
using System.Windows.Controls;
using System.Windows.Media;
using Obj=System.Collections.Generic.Dictionary<string,object>;

// A proof link shows one fact about private payments to whoever holds the link.
// White paper is the reader with the link, next to grey for everyone and yellow
// for what stays private.
sealed partial class Wallet {
    const int ProofMost=10;
    static string Counted(int n){return n==1?"1 payment":n+" payments";}
    static string ProofName(Obj r){
        int n=((IList)r["payments"]).Count;
        switch(Str(r,"form")){
            case "one":return "One payment";
            case "total":return "Total of "+Counted(n);
            default:return "At least "+Amount(r["floor"])+" in "+Counted(n);
        }
    }
    bool Payable(Obj row){
        string from=Str(row,"from"),to=Str(row,"to"),none="0x"+new string('0',40);
        return from!=none && to!=none && from!=to;
    }
    static Border Sheet(string id,string title,out StackPanel body){
        var sheet=Slip(id,title,false,out body);
        sheet.Background=ColorOf(Paper);sheet.BorderBrush=ColorOf(Ink);sheet.BorderThickness=new Thickness(1.5);return sheet;
    }
    static void Lines(Panel body,params string[] lines){
        body.Children.RemoveRange(1,body.Children.Count-1);
        foreach(var line in lines){var t=Text(line,15,Ink);t.Margin=new Thickness(0,0,0,7);body.Children.Add(t);}
    }
    void ProofPage(Obj first=null,string form="one",bool sent=false,string floor=""){
        try{LoadInbox();}catch{Notice("Saved history unavailable. Check your Windows profile.",true);return;}
        if(first!=null)sent=Str(first,"to")!=account;
        Go("activity");StartPage("","");
        var left=PaymentPane("Make a proof link");
        var chosen=new List<Obj>();if(first!=null)chosen.Add(first);
        var intro=Text("Send a link that shows one fact about your payments. The reader needs no wallet.",16,Ink);left.Children.Add(intro);
        var kinds=new WrapPanel{Margin=new Thickness(0,8,0,4)};left.Children.Add(kinds);
        var ways=new WrapPanel();left.Children.Add(ways);
        var least=new StackPanel();left.Children.Add(least);
        var bound=Field("floor","They see only whether the total reaches this many cUSDCMock",floor,least);
        bound.IsUndoEnabled=false;bound.FontFamily=Display;bound.FontWeight=FontWeights.Bold;bound.FontSize=26;
        var head=Label("",15,Ink);head.Margin=new Thickness(0,12,0,4);NameControl(head,"proofCount");left.Children.Add(head);
        var list=new StackPanel();left.Children.Add(list);
        var more=ButtonFor("moreProof","More payments",()=>{});
        var right=new StackPanel{Margin=new Thickness(0,64,0,0)};
        StackPanel reader,closed,open;
        right.Children.Add(Sheet("proofReader","Whoever has the link",out reader));
        var kept=Slip("proofPrivate","Stays private",false,out closed);kept.Margin=new Thickness(0,14,0,0);right.Children.Add(kept);
        var seen=Slip("proofPublic","Everyone sees",true,out open);seen.Margin=new Thickness(0,14,0,0);right.Children.Add(seen);
        var modes=new List<Button>();var sides=new List<Button>();
        int shown=6;
        Action draw=null,explain=delegate{
            head.Text=form=="one"?"Choose the payment":chosen.Count+" of up to "+ProofMost+" chosen";
            string who="Both addresses, the block and the transaction";
            if(form=="one")Lines(reader,"The amount of this payment",who);
            else Lines(reader,form=="total"?"The total, as one number":"Yes or no: the total reaches your minimum","Which payments you counted, with both addresses",sent?"That you sent them":"That you received them");
            Lines(closed,form=="one"?"Every other amount":form=="total"?"The amount of each payment":"The total and the amount of each payment","Your balance");
            Lines(open,form=="one"?"That you opened this payment to someone":"That you made a proof, and which payments it counts","The network fee");
            if(form=="least")Lines(open,"That you made a proof, and which payments it counts","The minimum you ask for","The network fee");
        };
        draw=delegate{
            for(int i=0;i<modes.Count;i++)modes[i].IsEnabled=new[]{"one","total","least"}[i]!=form;
            for(int i=0;i<sides.Count;i++)sides[i].IsEnabled=(i==1)!=sent;
            least.Visibility=form=="least"?Visibility.Visible:Visibility.Collapsed;
            list.Children.Clear();
            var rows=ledger.rows.Where(x=>Payable(x) && (Str(x,"to")==account)!=sent).ToList();
            int n=0;
            foreach(var row in rows.Where(x=>chosen.Contains(x)).Concat(rows.Where(x=>!chosen.Contains(x))).Take(shown)){
                var item=row;string peer=Str(row,sent?"to":"from"),name=ContactName(peer);
                var tick=Tick("pay"+n++,(sent?"To ":"From ")+(name==""?Short(peer):name)+", block "+row["block"]);
                tick.IsChecked=chosen.Contains(item);
                tick.Checked+=delegate{
                    if(chosen.Contains(item))return;
                    if(form=="one" && chosen.Count>0){chosen.Clear();chosen.Add(item);draw();return;}
                    if(chosen.Count>=ProofMost){tick.IsChecked=false;Notice("One proof counts up to "+ProofMost+" payments.",true);return;}
                    Notice("");chosen.Add(item);explain();
                };
                tick.Unchecked+=delegate{chosen.Remove(item);explain();};
                list.Children.Add(tick);
            }
            if(rows.Count==0)list.Children.Add(Text(sent?"No sent payments in your saved activity yet.":"No received payments in your saved activity yet. Open Activity and refresh.",15,Ink));
            more.Visibility=rows.Count>shown?Visibility.Visible:Visibility.Collapsed;
            explain();
        };
        string[] forms={"one","total","least"},titles={"One amount","A total","At least…"};
        for(int i=0;i<3;i++){
            string pick=forms[i];
            var b=ButtonFor("filterProof"+i,titles[i],()=>{
                form=pick;if(form=="one" && chosen.Count>1)chosen.RemoveRange(1,chosen.Count-1);
                Notice("");draw();
            });
            b.MinHeight=40;b.Margin=new Thickness(0,0,8,8);modes.Add(b);kinds.Children.Add(b);
        }
        for(int i=0;i<2;i++){
            bool way=i==1;
            var b=ButtonFor("filterWay"+i,way?"Sent":"Received",()=>{sent=way;chosen.Clear();Notice("");draw();});
            b.MinHeight=36;b.Padding=new Thickness(14,5,14,6);b.Margin=new Thickness(0,0,8,8);sides.Add(b);ways.Children.Add(b);
        }
        more.Click+=delegate{shown+=10;draw();};more.MinHeight=36;more.Padding=new Thickness(14,5,14,6);
        left.Children.Add(more);
        bound.TextChanged+=delegate{Notice("");};
        var review=ButtonFor("review","Review proof",async()=>{
            string minimum=bound.Text.Trim();decimal parsed;
            if(chosen.Count==0){Notice("Choose at least one payment.",true);return;}
            if(form=="least" && !ValidAmount(minimum,out parsed)){Notice("Enter a positive amount with up to six decimal places.",true);bound.Focus();return;}
            var events=chosen.Select(x=>new Obj{{"block",x["block"]},{"index",x["index"]},{"hash",x["hash"]},{"canonical",x["canonical"]}}).ToArray();
            var picked=chosen.ToList();string mode=form;bool way=sent;int stamp=privacyEpoch;
            await Pay("proveReview",new Obj{{"form",mode},{"amount",mode=="least"?minimum:""},{"events",events}},r=>{
                if(Str(r,"existing")=="True"){ProofLink(r,"You already made this proof, so there was no fee.");return;}
                bool left_=stamp!=privacyEpoch;
                ProofReview(r,()=>ProofPage(mode=="one"?picked[0]:null,mode,way,minimum));
                if(left_ && coverTransfer!=null)coverTransfer();
            });
        },true);
        left.Children.Add(PaymentActions(review,ButtonFor("back","Cancel",Activity)));
        draw();
        Add(Columns(left,right,1.3));
    }
    void ProofReview(Obj draft,Action edit){
        StartPage("","");
        string form=Str(draft,"form");
        var rows=(IList)draft["payments"];
        var left=PaymentPane("Check this proof");
        StackPanel reader;
        left.Children.Add(Sheet("proofReader","Whoever has the link reads",out reader));
        bool yes=Str(draft,"shown")=="1",none=form!="least" && Str(draft,"shown")=="0";
        var fact=Heavy(form=="least"?(yes?"Yes":"No"):none?"0":Amount(draft["shown"]),44);fact.TextWrapping=TextWrapping.NoWrap;
        NameControl(fact,"value");privateFields.Add(fact);
        reader.Children.Add(new Viewbox{Child=fact,Height=60,Stretch=Stretch.Uniform,StretchDirection=StretchDirection.DownOnly,HorizontalAlignment=HorizontalAlignment.Left});
        reader.Children.Add(Label(form=="least"?"The total is "+Amount(draft["floor"])+" cUSDCMock or more":form=="one"?"cUSDCMock in this payment":"cUSDCMock in total",15,Ink));
        var facts=new StackPanel{Margin=new Thickness(0,14,0,0)};left.Children.Add(facts);
        FactLine(facts,"proofKind","Proof",ProofName(draft));
        bool sent=Str((Obj)rows[0],"from")==account;
        int i=0;
        foreach(Obj row in rows){
            string peer=Str(row,sent?"to":"from"),name=ContactName(peer);
            FactLine(facts,"proofPay"+i++,(sent?"To ":"From ")+(name==""?Short(peer):name),"Block "+row["block"]);
        }
        FactLine(facts,"fee","Maximum fee",Fee(draft["cap"]));
        var right=new StackPanel();
        var countdown=Mono("",14,Paper);NameControl(countdown,"reviewTimer");
        var tag=Tile(countdown,Ink,0);tag.Padding=new Thickness(9,4,9,4);
        var heading=Heavy("Confirm",26);var top=Between(heading,tag);top.Margin=new Thickness(0,0,0,10);right.Children.Add(top);
        var controls=new StackPanel();right.Children.Add(controls);
        controls.Children.Add(Text("You cannot take this access back. Anyone who gets the link can read it.",15,Ink));
        controls.Children.Add(Text(form=="one"?"Your other payments stay private.":"The reader can tell which payments you counted, but not that you left others out.",15,Ink));
        if(form=="least" && !yes)controls.Children.Add(Badge("This proof would answer No"));
        if(none)controls.Children.Add(Badge("No tokens moved in this proof"));
        var password=Password("authorize","Wallet password",controls);
        var box=Tick("consent","I want whoever has this link to read this.");paymentApproval=box;controls.Children.Add(box);
        long expires=Convert.ToInt64(draft["expires"],CultureInfo.InvariantCulture);
        var age=System.Diagnostics.Stopwatch.StartNew();int remaining=0;
        var submit=ButtonFor("submit","Make the link",async()=>{
            if(busy || !IsActive || box!=paymentApproval || !box.IsVisible)return;
            if(expiryTick!=null)expiryTick();
            if(remaining<=0 || box.IsChecked!=true || !HasPassword(password))return;
            box.IsChecked=false;string confirmation=password.Password;password.Clear();
            var sending=Pay("assetSend",new Obj{{"confirmed",true},{"review",draft}},r=>{
                foreach(var key in new[]{"form","floor","payments"})r[key]=draft[key];
                ProofLink(r,"");
            },true,confirmation);
            confirmation=null;await sending;
        },true);
        Action gate=delegate{
            submit.IsEnabled=box.IsChecked==true && HasPassword(password);
            string hint=submit.IsEnabled?"Make the link":!HasPassword(password)?"Enter password":"Approve";
            ((TextBlock)((Panel)submit.Content).Children[0]).Text=hint;AutomationProperties.SetName(submit,hint);
        };
        box.Checked+=delegate{gate();};box.Unchecked+=delegate{gate();};password.PasswordChanged+=delegate{Notice("");gate();};gate();
        controls.Children.Add(PaymentActions(submit,ButtonFor("back","Edit",edit)));
        var expired=new StackPanel{Visibility=Visibility.Collapsed};right.Children.Add(expired);
        expired.Children.Add(Text("Your password and approval were cleared. Review the proof again to continue.",14,Ink));
        expired.Children.Add(PaymentActions(ButtonFor("editExpired","Edit",edit,true),ButtonFor("cancelExpired","Cancel",Activity)));
        TransferPage(Columns(left,right,1.2));
        expiryTick=delegate{
            if(busy){countdown.Text="Working…";return;}
            remaining=(int)Math.Max(0,Math.Min(180-age.Elapsed.TotalSeconds,(expires-DateTimeOffset.UtcNow.ToUnixTimeMilliseconds())/1000.0));
            countdown.Text=remaining>0?"Expires in "+TimeSpan.FromSeconds(remaining).ToString(@"m\:ss"):"Expired";
            if(remaining>0)return;
            password.Clear();box.IsChecked=false;password.IsEnabled=box.IsEnabled=submit.IsEnabled=false;expiryTick=null;
            left.Visibility=Visibility.Collapsed;controls.Visibility=Visibility.Collapsed;expired.Visibility=Visibility.Visible;
            heading.Text="Time is up";Notice("");
        };
        expiryTick();
    }
    void ProofLink(Obj r,string note){
        Go("activity");StartPage("","");
        string link=Str(r,"link");
        var left=PaymentPane("Your proof link");
        StackPanel body;
        var sheet=Sheet("proofReady",ProofName(r),out body);left.Children.Add(sheet);
        // The full link opens the amount, so the page never prints all of it.
        int cut=link.IndexOf('#');
        var text=Label(link.Substring(8,cut-8)+"#"+link.Substring(cut+1,6)+"…"+link.Substring(link.Length-6),15,Ink);
        text.FontFamily=new FontFamily("Consolas");NameControl(text,"proofLink");body.Children.Add(text);
        var copy=ButtonFor("copy","Copy link",()=>Copy(link),true);
        left.Children.Add(PaymentActions(copy,ButtonFor("back","Back to wallet",Account)));
        if(r.ContainsKey("fee"))FactLine(left,"fee","Fee paid",Fee(r["fee"]));
        if(Str(r,"hash")!="")PaymentFact(left,"hash","Transaction ID",Str(r,"hash"));
        var right=new StackPanel{Margin=new Thickness(0,64,0,0)};
        StackPanel care;
        right.Children.Add(Slip("proofCare","Before you send it",true,out care));
        Lines(care,"Anyone with this link can read it. Send it the way you would send a private message.","You cannot take it back.","The reader opens it in a browser, without a wallet and without a fee.");
        right.Children.Add(new Border{Height=14});
        right.Children.Add(Text("You can copy this link again from Proof links as long as this PC keeps your wallet's records.",14,Ink));
        right.Children.Add(Small(ButtonFor("proofs","Proof links",Proofs)));
        Add(Columns(left,right,1.3));
        if(note!="")Notice(note);
    }
    async void Proofs(){
        await Pay("assetLog",new Obj(),ShowProofs);
    }
    void ShowProofs(Obj r){
        Go("activity");StartPage("","");
        var left=PaymentPane("Proof links");
        int i=0;
        foreach(Obj e in (IList)r["rows"]){
            if(Str(e,"kind")!="prove")continue;
            var row=e;string id=Str(row,"nonce");
            bool waiting=Convert.ToBoolean(row["pending"]),failed=Str(row,"failed")=="True";
            string detail=waiting?"Waiting for its receipt":failed?"Not made, a fee was charged":"Made in block "+row["block"];
            left.Children.Add(Ruled(RowButton("proof"+i++,ProofName(row)+". "+detail,Entry(waiting?"\uE823":failed?"\uE711":"\uE71B",ProofName(row),detail,Symbol("\uE76C",13,Ink)),async()=>{
                if(waiting)await RecoverAsset(id);
                else if(failed)Notice("This proof was not made. You can make it again from Activity.");
                else await Call(new{cmd="proof_link",row=row},"Preparing the link",answer=>{
                    var again=new Obj(row);again["link"]=(string)answer;ProofLink(again,"");
                });
            })));
        }
        if(i==0)left.Children.Add(Text("No proof links on this PC yet.",16,Ink));
        left.Children.Add(new Border{Height=18});
        left.Children.Add(PaymentActions(ButtonFor("newProof","Make a proof link",()=>ProofPage(),true),ButtonFor("back","Activity",Activity)));
        var right=new StackPanel{Margin=new Thickness(0,64,0,0)};
        StackPanel body;
        right.Children.Add(Sheet("proofUse","What it is good for",out body));
        Lines(body,"Show a landlord that your pay reaches a minimum, without showing your pay.","Show an accountant the total of ten invoices, without showing each one.","Settle a dispute about one payment.");
        Add(Columns(left,right,1.3));
    }
}
