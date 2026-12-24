<?php
// Reads [{"template": "...", "data": {...}}] on stdin and renders each with Smarty,
// under limits like those WHMCS documents for email templates.
require '/app/vendor/autoload.php';

$cases = json_decode(stream_get_contents(STDIN), true, 512, JSON_THROW_ON_ERROR);
$results = [];
foreach ($cases as $case) {
    $smarty = new Smarty();
    $smarty->setCompileDir('/tmp/compile');
    $policy = new Smarty_Security($smarty);
    $policy->allowed_modifiers = ['escape', 'count', 'urlencode', 'ucfirst', 'date_format'];
    $policy->php_functions = ['isset', 'empty', 'count', 'sizeof', 'in_array', 'is_array', 'time', 'nl2br'];
    $policy->disabled_tags = ['block', 'function', 'include'];
    $policy->static_classes = null;
    $smarty->enableSecurity($policy);

    $warnings = [];
    set_error_handler(function (int $level, string $message) use (&$warnings) {
        $warnings[] = $message;
        return true;
    });
    try {
        $smarty->assign($case['data']);
        $results[] = ['output' => $smarty->fetch('eval:' . $case['template']), 'warnings' => $warnings];
    } catch (Throwable $e) {
        $results[] = ['error' => $e->getMessage(), 'warnings' => $warnings];
    } finally {
        restore_error_handler();
    }
}
echo json_encode($results, JSON_THROW_ON_ERROR);
