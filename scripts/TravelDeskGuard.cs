using System;
using System.Linq;
using System.Text.RegularExpressions;
using Microsoft.Xrm.Sdk;
using Microsoft.Xrm.Sdk.Query;

namespace TravelDesk {
 // Synchronous PreOperation only. Run as the reviewed service principal.
 // Unsecure configuration = department GUID, USD currency GUID, service user GUID.
 public sealed class DraftGuard : IPlugin {
  readonly Guid department, currency, service;
  public DraftGuard(string configuration, string secure) {
   var v = configuration.Split(',');
   department = Guid.Parse(v[0]); currency = Guid.Parse(v[1]); service = Guid.Parse(v[2]);
   Require(v.Length == 3 && department != Guid.Empty && currency != Guid.Empty && service != Guid.Empty);
  }
  static void Require(bool ok) {
   if (!ok) throw new InvalidPluginExecutionException("Travel Desk access denied or draft changed. Refresh before retrying.");
  }
  static Guid Ref(Entity e, string name) {
   var r = e.GetAttributeValue<EntityReference>(name);
   Require(r != null && r.Id != Guid.Empty);
   return r.Id;
  }
  static void Only(Entity e, string allowed) {
   var fields = allowed.Split(' ');
   Require(e.Attributes.Keys.All(k => fields.Contains(k)));
  }
  static void Positive(Entity row, string field) {
   var amount = row.GetAttributeValue<Money>(field);
   Require(amount != null && amount.Value > 0 && decimal.Round(amount.Value,2) == amount.Value);
  }
  public void Execute(IServiceProvider host) {
   var c = (IPluginExecutionContext)host.GetService(typeof(IPluginExecutionContext));
   Require(c.Stage == 20 && c.Mode == 0 && c.IsInTransaction && c.UserId == service);
   var e = c.InputParameters["Target"] as Entity;
   Require(e != null && e.LogicalName == c.PrimaryEntityName);
   if(c.InitiatingUserId == service) return;
   var api = ((IOrganizationServiceFactory)host.GetService(typeof(IOrganizationServiceFactory))).CreateOrganizationService(service);
   var caller = api.Retrieve("systemuser",c.InitiatingUserId,new ColumnSet("azureactivedirectoryobjectid","isdisabled"));
   var oid = caller.GetAttributeValue<Guid>("azureactivedirectoryobjectid");
   Require(oid != Guid.Empty && caller.Contains("isdisabled") && !caller.GetAttributeValue<bool>("isdisabled"));
   var query = new QueryExpression("td_employee") { TopCount=2, ColumnSet=new ColumnSet("td_role","td_departmentid","ownerid") };
   query.Criteria.AddCondition("td_entraidobjectid",ConditionOperator.Equal,oid.ToString());
   query.Criteria.AddCondition("statecode",ConditionOperator.Equal,0);
   var people = api.RetrieveMultiple(query).Entities;
   Require(people.Count == 1 && Ref(people[0],"td_departmentid")==department &&
    Ref(people[0],"ownerid")==caller.Id && people[0].GetAttributeValue<string>("td_role")=="Employee");
   if(e.Contains("ownerid")) Require(Ref(e,"ownerid")==caller.Id);
   if(e.Contains("transactioncurrencyid")) Require(Ref(e,"transactioncurrencyid")==currency);
   var create = c.MessageName=="Create";
   if(e.LogicalName=="td_travelrequest"){
    // Same-value lock from the expense guard, no external writes to request status.
    if(!create && c.ParentContext!=null && c.ParentContext.PrimaryEntityName=="td_expenseitem" &&
       c.ParentContext.UserId==service && e.Attributes.Count==1 && e.Contains("td_name"))return;
    Require(create && Ref(e,"td_employeeid")==people[0].Id && Ref(e,"td_departmentid")==department);
    Only(e,"td_name td_employeeid td_departmentid td_destination td_businesspurpose td_startdate td_enddate td_estimatedamount td_status td_submissionversion ownerid transactioncurrencyid td_travelrequestid");
    Require(Regex.IsMatch(e.GetAttributeValue<string>("td_name")??"", @"^TD-QA-PAGES-[a-fA-F0-9]{18}$"));
    Require(e.Contains("td_startdate") && e.Contains("td_enddate") &&
      e.GetAttributeValue<DateTime>("td_startdate")<=e.GetAttributeValue<DateTime>("td_enddate"));
    Require(e.GetAttributeValue<int>("td_submissionversion")==0 && e.Contains("td_status") &&
      e.GetAttributeValue<OptionSetValue>("td_status").Value==795710000);
    Positive(e,"td_estimatedamount");
   } else {
    Require(e.LogicalName=="td_expenseitem" && (create || c.MessageName=="Update"));
    Only(e,"td_name td_amount td_expensedate td_receiptreference td_travelrequestid td_expenseitemid ownerid transactioncurrencyid");
    var parent=Ref(e,"td_travelrequestid");
    if(!create){
     var old=api.Retrieve(e.LogicalName,e.Id,new ColumnSet("ownerid","td_travelrequestid"));
     Require(Ref(old,"ownerid")==caller.Id && Ref(old,"td_travelrequestid")==parent);
    }
    Positive(e,"td_amount");
    var r=api.Retrieve("td_travelrequest",parent,new ColumnSet("ownerid","td_employeeid","td_departmentid","td_name"));
    Require(Ref(r,"ownerid")==caller.Id && Ref(r,"td_employeeid")==people[0].Id && Ref(r,"td_departmentid")==department);
    var hold=new Entity(r.LogicalName,r.Id);
    hold["td_name"]=r["td_name"];
    api.Update(hold);
    var current=api.Retrieve(r.LogicalName,r.Id,new ColumnSet("td_status","td_submissionversion","td_employeeid","ownerid"));
    Require(Ref(current,"ownerid")==caller.Id && Ref(current,"td_employeeid")==people[0].Id &&
     current.GetAttributeValue<OptionSetValue>("td_status").Value==795710000 && current.GetAttributeValue<int>("td_submissionversion")==0);
   }
   e["transactioncurrencyid"]=new EntityReference("transactioncurrency",currency);
  }
 }
}
