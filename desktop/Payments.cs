using System;
using Obj=System.Collections.Generic.Dictionary<string,object>;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Media;

sealed partial class Wallet {
    Action coverTransfer;
    // Keep the draft intact while the user checks an address in another app.
    // Collapsing the entire form also takes it out of keyboard navigation.
    void TransferPage(UIElement content,bool hidden=false){
        var root=new Grid();
        var shield=PaymentPane("Transfer hidden");
        shield.MaxWidth=420;
        shield.HorizontalAlignment=HorizontalAlignment.Center;
        shield.Children.Add(Text("You switched windows. Check the payment details again before sending.",15,Ink));
        var resume=ButtonFor("resumeTransfer","Show details",()=>{
            if(busy || !IsActive || ExpireSession())return;
            shield.Visibility=Visibility.Collapsed;
            content.Visibility=Visibility.Visible;
            Notice("");
            FloatIn(content);
        },true);
        shield.Children.Add(PaymentActions(resume,ButtonFor("cancelTransfer","Cancel",Account)));
        root.Children.Add(content);root.Children.Add(shield);
        shield.Visibility=Visibility.Collapsed;
        coverTransfer=delegate{
            content.Visibility=Visibility.Collapsed;
            shield.Visibility=Visibility.Visible;
        };
        Add(root);
        if(hidden || !IsActive)coverTransfer();
    }
    void FillBalance(TextBox entry,Obj result,TextBlock timer){
        var units=Convert.ToDecimal(result["balance"],System.Globalization.CultureInfo.InvariantCulture);
        if(units<=0){Notice("No cUSDCMock is available to send.",true);return;}
        if(mask!=null)Conceal();
        entry.Text=Amount(units);
        string revealed=entry.Text;
        TextChangedEventHandler changed=null;
        changed=delegate{if(entry.Text!=revealed)Conceal();};
        entry.TextChanged+=changed;
        ShowTemporarily(timer,delegate{
            entry.TextChanged-=changed;
            if(entry.Text==revealed)entry.Clear();
            timer.Text="Up to 6 decimals";
            timer.Visibility=Visibility.Visible;
        });
        entry.Focus();entry.SelectAll();
        Notice("Full balance entered. Edit or review it within 30 seconds.");
    }
    StackPanel PaymentPane(string title){
        var pane=new StackPanel();
        var heading=Heavy(title,40);
        NameControl(heading,"title");
        heading.TextWrapping=TextWrapping.NoWrap;
        pane.Children.Add(new Viewbox{Child=heading,Height=54,Stretch=Stretch.Uniform,
            StretchDirection=StretchDirection.DownOnly,HorizontalAlignment=HorizontalAlignment.Left,
            Margin=new Thickness(0,0,0,10)});
        return pane;
    }
    Grid PaymentActions(Button primary,Button other){
        var row=new Grid{Margin=new Thickness(0,6,0,12)};
        row.ColumnDefinitions.Add(new ColumnDefinition());
        row.ColumnDefinitions.Add(new ColumnDefinition{Width=GridLength.Auto});
        primary.Margin=new Thickness(0,0,10,0);
        other.Margin=new Thickness(0);
        primary.Padding=other.Padding=new Thickness(10,8,10,8);
        other.MinWidth=91;
        Grid.SetColumn(other,1);
        row.Children.Add(primary);row.Children.Add(other);
        return row;
    }
    Grid SummaryCard(UIElement upper,UIElement lower,bool open=false){
        var banner=new StackPanel();
        banner.Children.Add(new Border{Child=upper,Background=ColorOf(open?Loud:Hush),Padding=new Thickness(18,15,18,16),CornerRadius=new CornerRadius(6,6,0,0)});
        banner.Children.Add(new Border{Child=lower,Background=ColorOf(Paper),Padding=new Thickness(18,12,18,16),CornerRadius=new CornerRadius(0,0,6,6)});
        return Printed(banner);
    }
    StackPanel AmountPanel(string caption,string amount,bool confidential=false,bool warning=false,string kind=null){
        var panel=new StackPanel();
        if(kind!=null){
            var state=Mono(kind,13,OnGold);
            NameControl(state,"kind");
            panel.Children.Add(Between(Mono(caption,13,OnGold),state));
        }else panel.Children.Add(Between(Mono(caption,13,OnGold),Symbol(warning?"\uE7BA":confidential?"\uE73E":"\uE74A",18,OnGold)));
        var number=Heavy(amount,28,OnGold);
        number.TextWrapping=TextWrapping.NoWrap;
        NameControl(number,"value");
        if(confidential)privateFields.Add(number);
        panel.Children.Add(new Viewbox{Child=confidential?(UIElement)Hushed(number):number,Height=kind==null?50:40,Stretch=Stretch.Uniform,
            StretchDirection=StretchDirection.DownOnly,HorizontalAlignment=HorizontalAlignment.Left});
        return panel;
    }
    void PaymentFact(Panel panel,string id,string title,string value,bool confidential=false){
        var field=new StackPanel{Margin=new Thickness(0,8,0,10)};
        field.Children.Add(Label(title,14,Ink,false));
        var line=Mono(value,confidential?17:14);
        line.Margin=new Thickness(0,4,0,0);
        NameControl(line,id);
        if(confidential)privateFields.Add(line);
        if(value.Length==42 || confidential){
            line.TextWrapping=TextWrapping.NoWrap;
            field.Children.Add(new Viewbox{Child=line,Stretch=Stretch.Uniform,
                StretchDirection=StretchDirection.DownOnly,HorizontalAlignment=HorizontalAlignment.Left});
        }else{
            line.MaxWidth=320;line.HorizontalAlignment=HorizontalAlignment.Left;
            field.Children.Add(line);
        }
        panel.Children.Add(field);
    }
    static TextBlock FactLine(Panel panel,string id,string key,string value){
        var line=Mono(value,14);
        NameControl(line,id);
        var split=Between(Label(key,14,Ink),line);
        var row=new Border{Child=split,BorderBrush=ColorOf("#DAD6C8"),
            BorderThickness=new Thickness(0,1,0,0),Margin=new Thickness(0,7,0,0),
            Padding=new Thickness(0,7,0,id=="fee"?5:0)};
        panel.Children.Add(row);return line;
    }
    // Fills in as the user types, except the amount.
    StackPanel OutsideView(TextBox to){
        var panel=new StackPanel{Margin=new Thickness(0,64,0,0)};
        StackPanel body;
        var slip=Slip("privacyPublic","Everyone will see",true,out body);
        SlipLine(body,"From",Short(account));
        var target=SlipLine(body,"To","");
        Action fill=delegate{string t=to.Text.Trim();target.Text=t==""?"Not filled in yet":Short(t);};
        to.TextChanged+=delegate{fill();};fill();
        SlipLine(body,"Highest fee","0.000225 tBNB");
        SlipLine(body,"Amount",Blot(30));
        panel.Children.Add(slip);
        var note=Text("You usually pay much less than the highest fee. What is left over covers your next payment.",14,Ink);note.Margin=new Thickness(2,16,0,8);panel.Children.Add(note);
        var read=Text("To check your balance, the wallet asks for one day of read access. It cannot move money.",14,Ink);read.Margin=new Thickness(2,0,0,0);panel.Children.Add(read);
        return panel;
    }
}
