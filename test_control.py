import unittest
from unittest.mock import patch,Mock
from tempfile import TemporaryDirectory
from pathlib import Path
from irrigation import control as c

class Gate(unittest.TestCase):
    def test_password(self):
        with TemporaryDirectory() as tmp,patch.object(c,'KEY',Path(tmp)/'key'),patch.object(c,'failures',[]):
            pw='sample-only-123'
            c.password_check(pw,True)
            self.assertNotIn(pw.encode(),c.KEY.read_bytes())
            c.password_check(pw)
            with self.assertRaises(c.HTTPException): c.password_check(pw,True)
            for _ in range(5):
                with self.assertRaises(c.HTTPException): c.password_check('incorrect-test')
            with self.assertRaises(c.HTTPException) as err:c.password_check(pw)
            self.assertEqual(err.exception.status_code,429)

    def test_interlocks(self):
        send=Mock()
        data=dict(ref='ref',channel=2,desired='on',confirm=True)
        info=dict(online=False,uiid=138,deviceid='dummy',params={'switches':[{'outlet':1,'switch':'off'}]})
        rows=[dict(itemType=2,itemData=info)]
        run=lambda:c.execute(data,{'ref':'dummy'},lambda:rows,send)
        with self.assertRaises(c.HTTPException):run()
        with patch.dict(c.APPROVED,{('dummy',2):'bench'}),patch.object(c,'password_check'),patch.object(c.time,'sleep'):
            with self.assertRaises(c.HTTPException):run()
            send.assert_not_called()
            info['online']=True
            send.side_effect=lambda body:info.update(params=body['params'])
            run()
            with self.assertRaises(c.HTTPException):run()
            send.assert_called_once_with(dict(type=1,id='dummy',params={'switches':[{'outlet':1,'switch':'on'}]}))
