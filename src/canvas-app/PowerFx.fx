// Employee Request screen
With(
  {
    startDate: dteStartDate.SelectedDate,
    endDate: dteEndDate.SelectedDate,
    amount: Value(txtEstimatedAmount.Text)
  },
  If(
    IsBlank(txtDestination.Text) ||
    IsBlank(txtPurpose.Text) ||
    amount <= 0 ||
    startDate > endDate,
    Notify("Complete all fields. Amount must be positive and end date cannot precede start date.", NotificationType.Error),
    Set(varPolicy, First(Filter('Travel Policies', Department.Department = varCurrentEmployee.Department.Department And Active = true)));
    If(amount > varPolicy.'Request Cap',
      Notify("Request exceeds the department policy cap.", NotificationType.Error),
      Patch('Travel Requests', Defaults('Travel Requests'), {
        Employee: varCurrentEmployee,
        Department: varCurrentEmployee.Department,
        Destination: txtDestination.Text,
        'Business Purpose': txtPurpose.Text,
        'Start Date': startDate,
        'End Date': endDate,
        'Estimated Amount': amount,
        'Request Status': 'Request Status (Travel Requests)'.'Pending Manager',
        'Submission Version': 1,
        'Idempotency Key': GUID(),
        'Submitted On': Now()
      });
      Navigate(scrHistory, ScreenTransition.Fade)
    )
  )
);

// Resubmit
Patch('Travel Requests', LookUp('Travel Requests', 'Travel Request' = varSelectedRequest.'Travel Request'), {
  'Request Status': 'Request Status (Travel Requests)'.'Pending Manager',
  'Submission Version': varSelectedRequest.'Submission Version' + 1,
  'Return Reason': Blank(),
  'Idempotency Key': GUID(),
  'Submitted On': Now()
});

// Manager/Finance decision; server flow and Dataverse roles remain authoritative.
Patch('Approval Records', Defaults('Approval Records'), {
  'Travel Request': varSelectedRequest,
  Stage: varApprovalStage,
  Decision: drpDecision.Selected.Value,
  Comment: txtApprovalComment.Text,
  'Approved At': Now(),
  'Approver Object ID': varCurrentEmployee.'Entra Object ID'
});

// Responsive breakpoints
Set(varLayoutColumns, If(App.Width < 640, 1, If(App.Width < 1000, 2, 3)));
Set(varIsMobile, App.Width < 640);
Set(varStatusFill, Switch(varSelectedRequest.'Request Status',
  'Request Status (Travel Requests)'.Approved, RGBA(16,124,65,1),
  'Request Status (Travel Requests)'.Rejected, RGBA(168,0,0,1),
  'Request Status (Travel Requests)'.Returned, RGBA(202,80,16,1),
  RGBA(0,103,184,1)
));