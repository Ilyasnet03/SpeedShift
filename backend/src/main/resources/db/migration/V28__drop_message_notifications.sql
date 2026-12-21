-- Les nouveaux messages ne passent plus par la cloche des notifications :
-- ils sont signalés uniquement par le badge « Messages » (conversations non lues).
DELETE FROM notifications WHERE type = 'NEW_MESSAGE';
